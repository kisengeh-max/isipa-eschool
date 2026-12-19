import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lireCache, ecrireCache } from '../../lib/horsligne'
import {
  chargerMessagesEtudiant, envoyerMessage, messagesEnAttente, ecouterFile, ecouterTempsReel, marquer, statut,
} from '../../lib/messagerie'
import { notificationsPossibles, permission, activerNotifications } from '../../lib/notifications'
import { dateISO } from '../../lib/dates'
import Discussion, { Coches } from '../../composants/Discussion'
import Icone from '../../composants/Icone'
import { notifier } from '../../composants/Dialogues'
import { LOGO } from '../../config'

/**
 * Données de la messagerie de l'étudiant (chargées même quand l'onglet Messages est fermé,
 * pour afficher le nombre de messages non lus sur le bouton du bas).
 */
export function useMessagesEtudiant(profil, enLigne) {
  const [messages, setMessages] = useState([])
  const [lus, setLus] = useState(() => new Set())
  const [attente, setAttente] = useState([])
  const minuteur = useRef(0)

  const recharger = useCallback(async () => {
    if (!navigator.onLine || !profil) return
    try {
      const d = await chargerMessagesEtudiant()
      setMessages(d.messages)
      setLus(new Set(d.lus))
      await ecrireCache('etudiant-messages', d)
      // accusé de réception : 2 coches grises chez le chef
      const recus = d.messages.filter((m) => m.cible === 'etudiant' && !m.de_etudiant && !m.distribue_le).map((m) => m.id)
      if (recus.length) marquer(recus, false)
    } catch { /* hors ligne : on garde les données de l'appareil */ }
  }, [profil])

  const relireAttente = useCallback(async () => setAttente(await messagesEnAttente()), [])

  useEffect(() => {
    (async () => {
      const c = await lireCache('etudiant-messages')
      if (c) { setMessages(c.valeur.messages ?? []); setLus(new Set(c.valeur.lus ?? [])) }
      relireAttente()
    })()
  }, [relireAttente])

  useEffect(() => { recharger() }, [recharger, enLigne])

  // Temps réel + vérification toutes les 45 s quand l'application est ouverte
  useEffect(() => {
    if (!profil) return
    const plusTard = () => { clearTimeout(minuteur.current); minuteur.current = setTimeout(recharger, 400) }
    const arret = ecouterTempsReel(plusTard)
    const t = setInterval(() => { if (document.visibilityState === 'visible') recharger() }, 45_000)
    const desFile = ecouterFile(() => { relireAttente(); plusTard() })
    return () => { arret(); clearInterval(t); desFile(); clearTimeout(minuteur.current) }
  }, [profil, recharger, relireAttente])

  const prives = useMemo(() => messages.filter((m) => m.cible === 'etudiant'), [messages])
  const annonces = useMemo(() => messages.filter((m) => m.cible !== 'etudiant'), [messages])
  const nonLusPrives = prives.filter((m) => !m.de_etudiant && !m.lu_le)
  const nonLusAnnonces = annonces.filter((m) => !lus.has(m.id))

  async function lire(fil) {
    if (fil === 'chef' && nonLusPrives.length) {
      const ids = nonLusPrives.map((m) => m.id)
      const maintenant = new Date().toISOString()
      setMessages((l) => l.map((m) => (ids.includes(m.id) ? { ...m, lu_le: maintenant, distribue_le: m.distribue_le || maintenant } : m)))
      await marquer(ids, true)
    }
    if (fil === 'annonces' && nonLusAnnonces.length) {
      const ids = nonLusAnnonces.map((m) => m.id)
      setLus((s) => new Set([...s, ...ids]))
      await marquer(ids, true)
    }
  }

  return { prives, annonces, attente, nonLusPrives, nonLusAnnonces, nonLus: nonLusPrives.length + nonLusAnnonces.length, lire, recharger }
}

const deux = (n) => String(n).padStart(2, '0')
function moment(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (dateISO(d) === dateISO()) return `${deux(d.getHours())}:${deux(d.getMinutes())}`
  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)}`
}

export default function MessagesEtudiant({ profil, donnees, fil, ouvrirFil, fermerFil }) {
  const { prives, annonces, attente, nonLusPrives, nonLusAnnonces, lire } = donnees
  const [notif, setNotif] = useState(permission())
  const [premierNonLu, setPremierNonLu] = useState(null)

  // À l'ouverture d'une discussion : repère le premier non lu, puis marque comme lu
  useEffect(() => {
    if (!fil) return
    const liste = fil === 'chef' ? nonLusPrives : nonLusAnnonces
    setPremierNonLu(liste[0]?.id ?? null)
    lire(fil)
  }, [fil]) // eslint-disable-line react-hooks/exhaustive-deps

  // Nouveau message reçu pendant que la discussion est ouverte : lu tout de suite
  const nbNonLus = fil === 'chef' ? nonLusPrives.length : fil === 'annonces' ? nonLusAnnonces.length : 0
  useEffect(() => {
    if (fil && nbNonLus && document.visibilityState === 'visible') lire(fil)
  }, [fil, nbNonLus]) // eslint-disable-line react-hooks/exhaustive-deps

  async function activer() {
    const r = await activerNotifications()
    setNotif(permission())
    if (r.ok) notifier('Notifications activées sur ce téléphone.')
    else notifier(r.erreur, 'erreur')
  }

  const promo = profil?.promotion?.nom ?? 'ma promotion'
  const mesAttente = attente.filter((m) => m.de_etudiant && m.etudiant_id === profil?.id)
  const filChef = [
    ...prives.map((m) => ({ ...m, moi: m.de_etudiant, statut: m.de_etudiant ? statut(m) : null })),
    ...mesAttente.map((m) => ({ ...m, moi: true, attente: true, statut: 'attente' })),
  ].sort((a, b) => a.envoye_le.localeCompare(b.envoye_le))
  const filAnnonces = annonces.map((m) => ({ ...m, moi: false, entete: m.cible === 'tous' ? 'À tous les étudiants' : promo }))

  if (fil === 'chef') {
    return (
      <Discussion titre="Chef de section" sousTitre="Réponse en général dans la journée"
        avatar={<img src={LOGO} alt="" />} messages={filChef} premierNonLu={premierNonLu}
        onRetour={fermerFil}
        onEnvoyer={(t) => envoyerMessage({ cible: 'etudiant', etudiant_id: profil.id, de_etudiant: true, contenu: t })}
        vide="Posez votre question au chef de section. Votre message part même sans Internet : il sera envoyé dès le retour du réseau." />
    )
  }
  if (fil === 'annonces') {
    return (
      <Discussion titre={`Annonces · ${promo}`} sousTitre="Informations pour toute la promotion"
        avatar={<Icone nom="annonce" />} messages={filAnnonces} premierNonLu={premierNonLu}
        onRetour={fermerFil} lectureSeule="Seul le chef de section peut écrire ici. Pour lui répondre, utilisez « Chef de section »."
        vide="Aucune annonce pour le moment." />
    )
  }

  const dernierChef = filChef[filChef.length - 1]
  const derniereAnnonce = filAnnonces[filAnnonces.length - 1]

  return (
    <div className="cascade" key="messages">
      <div className="titre-onglet"><h2>Messages</h2></div>

      {notificationsPossibles() && notif === 'default' && (
        <div className="carte pad carte-notif">
          <Icone nom="cloche" />
          <div style={{ flex: 1 }}>
            <strong>Soyez prévenu des nouveaux messages</strong>
            <p className="sous">Une notification apparaît sur votre téléphone, même application fermée.</p>
          </div>
          <button className="bouton jaune petit" onClick={activer}>Activer</button>
        </div>
      )}
      {notif === 'denied' && (
        <p className="aide" style={{ marginBottom: 12 }}>Notifications bloquées : autorisez-les dans les réglages de votre navigateur pour ce site.</p>
      )}

      <div className="carte liste-fils">
        <button className="fil" onClick={() => ouvrirFil('chef')}>
          <span className="fil-avatar"><img src={LOGO} alt="" /></span>
          <span className="fil-corps">
            <span className="fil-ligne"><strong>Chef de section</strong><small className={nonLusPrives.length ? 'non-lu' : ''}>{moment(dernierChef?.envoye_le)}</small></span>
            <span className="fil-ligne">
              <span className="fil-apercu">
                {dernierChef?.moi && dernierChef.statut && <Coches statut={dernierChef.statut} />}
                {dernierChef ? dernierChef.contenu : 'Écrivez au chef de section'}
              </span>
              {nonLusPrives.length > 0 && <b className="compteur">{nonLusPrives.length}</b>}
            </span>
          </span>
        </button>
        <button className="fil" onClick={() => ouvrirFil('annonces')}>
          <span className="fil-avatar annonce"><Icone nom="annonce" /></span>
          <span className="fil-corps">
            <span className="fil-ligne"><strong>Annonces · {promo}</strong><small className={nonLusAnnonces.length ? 'non-lu' : ''}>{moment(derniereAnnonce?.envoye_le)}</small></span>
            <span className="fil-ligne">
              <span className="fil-apercu">{derniereAnnonce ? derniereAnnonce.contenu : 'Aucune annonce pour le moment'}</span>
              {nonLusAnnonces.length > 0 && <b className="compteur">{nonLusAnnonces.length}</b>}
            </span>
          </span>
        </button>
      </div>
      <p className="aide centre" style={{ marginTop: 12 }}>Vos messages sont visibles uniquement par vous et les chefs de section.</p>
    </div>
  )
}

