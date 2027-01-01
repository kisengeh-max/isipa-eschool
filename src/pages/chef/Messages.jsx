import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { chargerPromotions, chargerEtudiants } from './donnees'
import {
  chargerConversations, chargerConversation, chargerAnnonces, envoyerMessage, messagesEnAttente, ecouterFile,
  ecouterTempsReel, marquer, statut, accuserReceptionChef, supprimerMessage,
} from '../../lib/messagerie'
import { notificationsPossibles, permission, activerNotifications } from '../../lib/notifications'
import { lienWhatsApp } from '../../lib/whatsapp'
import { couleurPromo } from '../../lib/promotions'
import { dateISO } from '../../lib/dates'
import Discussion, { Coches } from '../../composants/Discussion'
import Icone from '../../composants/Icone'
import Modale from '../../composants/Modale'
import { confirmer, notifier } from '../../composants/Dialogues'
import { supabase } from '../../lib/supabase'
import { BIENVENUE_DEFAUT } from '../../lib/bienvenue'

const deux = (n) => String(n).padStart(2, '0')
function quand(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return dateISO(d) === dateISO() ? `${deux(d.getHours())}:${deux(d.getMinutes())}` : `${deux(d.getDate())}/${deux(d.getMonth() + 1)}`
}
const initiales = (nom) => (nom || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase()

function useEstMobile() {
  const [m, setM] = useState(() => window.matchMedia('(max-width: 860px)').matches)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 860px)')
    const f = () => setM(q.matches)
    q.addEventListener('change', f)
    return () => q.removeEventListener('change', f)
  }, [])
  return m
}

export default function Messages() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const etudiantOuvert = params.get('etudiant')
  const annoncesOuvertes = params.get('fil') === 'annonces'
  const mobile = useEstMobile()

  const [promos, setPromos] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [conversations, setConversations] = useState([])
  const [fil, setFil] = useState([])
  const [annonces, setAnnonces] = useState({ annonces: [], lectures: {} })
  const [attente, setAttente] = useState([])
  const [recherche, setRecherche] = useState('')
  const [nouveau, setNouveau] = useState(false)
  const [bienvenue, setBienvenue] = useState(false)
  const [cibleAnnonce, setCibleAnnonce] = useState('tous')
  const [aussiWhatsApp, setAussiWhatsApp] = useState(false)
  const [premierNonLu, setPremierNonLu] = useState(null)
  const [notif, setNotif] = useState(permission())
  const [erreur, setErreur] = useState('')
  const minuteur = useRef(0)

  const chargerListe = useCallback(async () => {
    try { setConversations(await chargerConversations()); setErreur('') } catch { setErreur('Chargement impossible. Vérifiez la connexion.') }
  }, [])

  const chargerFil = useCallback(async () => {
    if (etudiantOuvert) {
      try {
        const l = await chargerConversation(etudiantOuvert)
        setFil(l)
        const nonLus = l.filter((m) => m.de_etudiant && !m.lu_le).map((m) => m.id)
        if (nonLus.length && document.visibilityState === 'visible') {
          await marquer(nonLus, true)
          chargerListe()
        }
      } catch { /* hors ligne */ }
    }
    if (annoncesOuvertes) { try { setAnnonces(await chargerAnnonces()) } catch { /* hors ligne */ } }
  }, [etudiantOuvert, annoncesOuvertes, chargerListe])

  useEffect(() => {
    chargerPromotions().then(setPromos).catch(() => {})
    chargerEtudiants().then(setEtudiants).catch(() => {})
    chargerListe()
    accuserReceptionChef()
    messagesEnAttente().then(setAttente)
  }, [chargerListe])

  // Ouverture d'une discussion : repère le premier message non lu
  useEffect(() => {
    setFil([]); setPremierNonLu(null)
    if (!etudiantOuvert) return
    chargerConversation(etudiantOuvert).then((l) => {
      setPremierNonLu(l.find((m) => m.de_etudiant && !m.lu_le)?.id ?? null)
      setFil(l)
      const nonLus = l.filter((m) => m.de_etudiant && !m.lu_le).map((m) => m.id)
      if (nonLus.length) marquer(nonLus, true).then(chargerListe)
    }).catch(() => {})
  }, [etudiantOuvert, chargerListe])
  useEffect(() => { if (annoncesOuvertes) chargerAnnonces().then(setAnnonces).catch(() => {}) }, [annoncesOuvertes])

  // Temps réel (+ vérification toutes les 45 s)
  useEffect(() => {
    const plusTard = () => { clearTimeout(minuteur.current); minuteur.current = setTimeout(() => { chargerListe(); chargerFil(); accuserReceptionChef() }, 400) }
    const arret = ecouterTempsReel(plusTard)
    const t = setInterval(() => { if (document.visibilityState === 'visible') plusTard() }, 45_000)
    const desFile = ecouterFile(async () => { setAttente(await messagesEnAttente()); plusTard() })
    return () => { arret(); clearInterval(t); desFile(); clearTimeout(minuteur.current) }
  }, [chargerListe, chargerFil])

  const parId = useMemo(() => new Map(etudiants.map((e) => [e.id, e])), [etudiants])
  const nomPromo = (id) => promos.find((p) => p.id === id)?.nom ?? ''

  function ouvrir(p) { setParams(p) }
  function fermer() {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else setParams({}, { replace: true })
  }

  async function activer() {
    const r = await activerNotifications()
    setNotif(permission())
    notifier(r.ok ? 'Notifications activées sur cet appareil.' : r.erreur, r.ok ? 'succes' : 'erreur')
  }

  // ---------------------------------------------------------------- Discussion avec un étudiant
  const etu = etudiantOuvert ? (parId.get(etudiantOuvert) ?? conversations.find((c) => c.etudiant_id === etudiantOuvert)) : null
  const nomEtu = etu?.nom_tel_que_fourni ?? etu?.nom ?? 'Étudiant'
  const promoEtu = etu?.promotion_id
  const whatsappEtu = etu?.whatsapp

  const messagesEtu = useMemo(() => [
    ...fil.map((m) => ({ ...m, moi: !m.de_etudiant, statut: !m.de_etudiant ? statut(m) : null })),
    ...attente.filter((m) => m.cible === 'etudiant' && m.etudiant_id === etudiantOuvert && !m.de_etudiant)
      .map((m) => ({ ...m, moi: true, attente: true, statut: 'attente' })),
  ].sort((a, b) => a.envoye_le.localeCompare(b.envoye_le)), [fil, attente, etudiantOuvert])

  function envoyerA(texte) {
    envoyerMessage({ cible: 'etudiant', etudiant_id: etudiantOuvert, contenu: texte })
    if (aussiWhatsApp && whatsappEtu) {
      const lien = lienWhatsApp(whatsappEtu, `${texte}\n\n— Chef de section, ISIPA E-SCHOOL`)
      if (lien) window.open(lien, '_blank', 'noopener')
    }
  }

  const actionsMessage = (m) => {
    const a = [{ libelle: 'Copier', icone: 'copier', action: () => navigator.clipboard?.writeText(m.contenu).then(() => notifier('Message copié.')) }]
    if (m.moi && !m.attente) {
      a.push({
        libelle: 'Supprimer pour tous', icone: 'corbeille', danger: true,
        action: async () => {
          if (!(await confirmer({ titre: 'Supprimer ce message ?', message: 'Il disparaîtra aussi chez le ou les étudiants.', bouton: 'Supprimer', danger: true }))) return
          if (await supprimerMessage(m.id)) { notifier('Message supprimé.'); chargerFil(); chargerListe() } else notifier('Suppression impossible.', 'erreur')
        },
      })
    }
    return a
  }

  // ---------------------------------------------------------------- Annonces
  const messagesAnnonces = useMemo(() => [
    ...annonces.annonces.map((m) => {
      const l = annonces.lectures[m.id] ?? { lus: 0, total: 0 }
      return {
        ...m, moi: true, entete: m.cible === 'tous' ? 'À tous les étudiants' : nomPromo(m.promotion_id),
        info: `Lu par ${l.lus} / ${l.total}`, statut: l.total && l.lus >= l.total ? 'lu' : l.lus > 0 ? 'distribue' : 'envoye',
      }
    }),
    ...attente.filter((m) => m.cible !== 'etudiant').map((m) => ({
      ...m, moi: true, attente: true, statut: 'attente', entete: m.cible === 'tous' ? 'À tous les étudiants' : nomPromo(m.promotion_id),
    })),
  ].sort((a, b) => a.envoye_le.localeCompare(b.envoye_le)), [annonces, attente, promos]) // eslint-disable-line react-hooks/exhaustive-deps

  function envoyerAnnonce(texte) {
    if (cibleAnnonce === 'tous') envoyerMessage({ cible: 'tous', contenu: texte })
    else envoyerMessage({ cible: 'promotion', promotion_id: Number(cibleAnnonce), contenu: texte })
  }

  // ---------------------------------------------------------------- Liste
  const derniereAnnonce = annonces.annonces[annonces.annonces.length - 1]
  const q = recherche.trim().toLowerCase()
  const listeFiltree = conversations.filter((c) => !q || (c.nom || '').toLowerCase().includes(q))
  const totalNonLus = conversations.reduce((n, c) => n + Number(c.non_lus || 0), 0)

  const panneauOuvert = !!etudiantOuvert || annoncesOuvertes

  const liste = (
    <div className="msg-liste">
      <div className="titre-vue" style={{ marginBottom: 12 }}>
        <div>
          <h1>Messages</h1>
          <p className="sous">{totalNonLus ? `${totalNonLus} message${totalNonLus > 1 ? 's' : ''} non lu${totalNonLus > 1 ? 's' : ''}` : 'Discussions avec les étudiants et annonces'}</p>
        </div>
      </div>
      <div className="outils">
        <button className="bouton jaune" onClick={() => ouvrir({ fil: 'annonces' })}><Icone nom="annonce" />Nouvelle annonce</button>
        <button className="bouton" onClick={() => setNouveau(true)}><Icone nom="plus" />Écrire à un étudiant</button>
        <button className="bouton" onClick={() => setBienvenue(true)}><Icone nom="bulle" />Message de bienvenue</button>
      </div>
      {notificationsPossibles() && notif === 'default' && (
        <div className="carte pad carte-notif" style={{ marginBottom: 12 }}>
          <Icone nom="cloche" />
          <div style={{ flex: 1 }}><strong>Être prévenu des messages des étudiants</strong><p className="sous">Notification sur cet appareil, même application fermée.</p></div>
          <button className="bouton jaune petit" onClick={activer}>Activer</button>
        </div>
      )}
      {erreur && <p className="erreur marge">{erreur}</p>}
      <div className="carte liste-fils">
        <button className={`fil ${annoncesOuvertes ? 'actif' : ''}`} onClick={() => ouvrir({ fil: 'annonces' })}>
          <span className="fil-avatar annonce"><Icone nom="annonce" /></span>
          <span className="fil-corps">
            <span className="fil-ligne"><strong>Annonces</strong><small>{quand(derniereAnnonce?.envoye_le)}</small></span>
            <span className="fil-ligne"><span className="fil-apercu">Messages à une promotion ou à tous les étudiants</span></span>
          </span>
        </button>
        {conversations.length > 4 && (
          <div className="recherche" style={{ margin: '8px 12px' }}>
            <Icone nom="recherche" /><input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un étudiant" />
          </div>
        )}
        {listeFiltree.map((c) => {
          const p = promos.find((x) => x.id === c.promotion_id)
          return (
            <button key={c.etudiant_id} className={`fil ${etudiantOuvert === c.etudiant_id ? 'actif' : ''}`} onClick={() => ouvrir({ etudiant: c.etudiant_id })}>
              <span className="fil-avatar" style={{ background: couleurPromo(p ?? { id: c.promotion_id }) }}>{initiales(c.nom)}</span>
              <span className="fil-corps">
                <span className="fil-ligne"><strong>{c.nom}</strong><small className={c.non_lus > 0 ? 'non-lu' : ''}>{quand(c.dernier_le)}</small></span>
                <span className="fil-ligne">
                  <span className="fil-apercu">{!c.de_etudiant && <Coches statut={c.lu_le ? 'lu' : c.distribue_le ? 'distribue' : 'envoye'} />}{c.dernier}</span>
                  {c.non_lus > 0 && <b className="compteur">{c.non_lus}</b>}
                </span>
              </span>
            </button>
          )
        })}
        {conversations.length === 0 && <p className="aide centre" style={{ padding: 18 }}>Aucune discussion pour le moment.</p>}
      </div>
    </div>
  )

  let panneau = null
  if (etudiantOuvert) {
    panneau = (
      <Discussion key={etudiantOuvert} pleinEcran={mobile} onRetour={mobile ? fermer : null}
        titre={nomEtu} sousTitre={nomPromo(promoEtu)}
        avatar={initiales(nomEtu)} couleur={couleurPromo({ id: promoEtu || 1 })}
        messages={messagesEtu} premierNonLu={premierNonLu} onEnvoyer={envoyerA} actionsMessage={actionsMessage}
        actions={whatsappEtu ? (
          <a className="icone-bouton transparent" href={lienWhatsApp(whatsappEtu, '')} target="_blank" rel="noreferrer" aria-label="Ouvrir WhatsApp" title="Ouvrir WhatsApp"><Icone nom="message" /></a>
        ) : null}
        basComposeur={whatsappEtu ? (
          <label className="case aussi-wa"><input type="checkbox" checked={aussiWhatsApp} onChange={(e) => setAussiWhatsApp(e.target.checked)} />Envoyer aussi par WhatsApp (secours)</label>
        ) : null}
        vide={`Écrivez à ${nomEtu}. Il recevra une notification sur son téléphone.`} />
    )
  } else if (annoncesOuvertes) {
    panneau = (
      <Discussion key="annonces" pleinEcran={mobile} onRetour={mobile ? fermer : null}
        titre="Annonces" sousTitre="Touchez une annonce pour la copier ou la supprimer"
        avatar={<Icone nom="annonce" />} messages={messagesAnnonces} onEnvoyer={envoyerAnnonce} actionsMessage={actionsMessage}
        placeholder={cibleAnnonce === 'tous' ? 'Annonce à tous les étudiants' : `Annonce à ${nomPromo(Number(cibleAnnonce))}`}
        basComposeur={(
          <div className="cibles">
            <span>Pour :</span>
            {promos.map((p) => (
              <button key={p.id} className={String(p.id) === cibleAnnonce ? 'actif' : ''} style={String(p.id) === cibleAnnonce ? { background: couleurPromo(p), color: '#fff', borderColor: 'transparent' } : undefined}
                onClick={() => setCibleAnnonce(String(p.id))}>{p.nom}</button>
            ))}
            <button className={cibleAnnonce === 'tous' ? 'actif' : ''} onClick={() => setCibleAnnonce('tous')}>Tous</button>
          </div>
        )}
        vide="Écrivez une annonce : tous les étudiants concernés la recevront, avec une notification." />
    )
  }

  return (
    <>
      <div className={`messagerie-chef ${panneauOuvert ? 'ouvert' : ''}`}>
        {(!mobile || !panneauOuvert) && liste}
        {!mobile && (
          <div className="msg-panneau carte">
            {panneau ?? <div className="msg-accueil"><Icone nom="bulle" /><strong>Choisissez une discussion</strong><span>ou écrivez une annonce à toute une promotion.</span></div>}
          </div>
        )}
        {mobile && panneau}
      </div>

      {bienvenue && <MessageBienvenue onFermer={() => setBienvenue(false)} />}

      {nouveau && (
        <ChoixEtudiant etudiants={etudiants} promos={promos} onFermer={() => setNouveau(false)}
          onChoisir={(e) => { setNouveau(false); ouvrir({ etudiant: e.id }) }} />
      )}
    </>
  )
}

function ChoixEtudiant({ etudiants, promos, onFermer, onChoisir }) {
  const [q, setQ] = useState('')
  const t = q.trim().toLowerCase()
  const liste = etudiants.filter((e) => e.actif && (!t || e.nom_tel_que_fourni.toLowerCase().includes(t))).slice(0, 60)
  return (
    <Modale titre="Écrire à un étudiant" onFermer={onFermer}>
      <div className="recherche marge"><Icone nom="recherche" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom de l'étudiant" /></div>
      <div className="liste-choix">
        {liste.map((e) => (
          <button key={e.id} className="fil" onClick={() => onChoisir(e)}>
            <span className="fil-avatar" style={{ background: couleurPromo({ id: e.promotion_id }) }}>{initiales(e.nom_tel_que_fourni)}</span>
            <span className="fil-corps"><strong>{e.nom_tel_que_fourni}</strong><small className="sous">{promos.find((p) => p.id === e.promotion_id)?.nom}</small></span>
          </button>
        ))}
        {liste.length === 0 && <p className="aide centre">Aucun étudiant trouvé.</p>}
      </div>
    </Modale>
  )
}

/** Texte envoyé automatiquement à chaque étudiant lors de sa toute première connexion */
function MessageBienvenue({ onFermer }) {
  const [texte, setTexte] = useState(null)
  const [occupe, setOccupe] = useState(false)
  useEffect(() => {
    supabase.from('reglages').select('valeur').eq('cle', 'message_bienvenue').maybeSingle()
      .then(({ data }) => setTexte(data?.valeur?.trim() ? data.valeur : BIENVENUE_DEFAUT))
  }, [])
  async function enregistrer() {
    setOccupe(true)
    const { error } = await supabase.from('reglages').upsert({ cle: 'message_bienvenue', valeur: texte.trim(), modifie_le: new Date().toISOString() })
    setOccupe(false)
    if (error) return notifier('Enregistrement impossible.', 'erreur')
    notifier('Message de bienvenue enregistré.')
    onFermer()
  }
  return (
    <Modale titre="Message de bienvenue" onFermer={onFermer}>
      <p className="aide marge">Envoyé automatiquement, une seule fois, à chaque étudiant lors de sa toute première connexion. {'{prenom}'} est remplacé par le prénom de l'étudiant.</p>
      {texte === null ? <p className="aide">Chargement…</p> : (
        <>
          <textarea rows={12} value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={3000} style={{ width: '100%' }} />
          <div className="outils" style={{ marginTop: 12, marginBottom: 0 }}>
            <button className="bouton jaune" onClick={enregistrer} disabled={occupe || !texte.trim()}><Icone nom="coche" />Enregistrer</button>
            <button className="bouton" onClick={() => setTexte(BIENVENUE_DEFAUT)}>Texte d'origine</button>
          </div>
        </>
      )}
    </Modale>
  )
}
