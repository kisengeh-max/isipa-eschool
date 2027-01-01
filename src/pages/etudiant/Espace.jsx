import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, estErreurReseau } from '../../lib/supabase'
import { lireCache, ecrireCache, viderCache, mettreEnFile, envoyerFile } from '../../lib/horsligne'
import { lireRole, ecrireRole } from '../../lib/session'
import { dateISO, ajouterJours, dateLongue, heureCourte, moment, dateHeure } from '../../lib/dates'
import { useEnLigne } from '../../composants/useEnLigne'
import Installer from '../../composants/Installer'
import Icone from '../../composants/Icone'
import IndicateurHorsLigne from '../../composants/IndicateurHorsLigne'
import BoutonTheme from '../../composants/BoutonTheme'
import { LOGO } from '../../config'
import { chargerFeries, ferieDuJour } from '../../lib/feries'
import { verifierNotifications, desactiverNotifications } from '../../lib/notifications'
import ReplaysEtudiant from './Replays'
import MessagesEtudiant, { useMessagesEtudiant } from './Messages'
import BarreBas from '../../composants/BarreBas'
import AssistanceVideo, { CarteAide } from '../../composants/AssistanceVideo'
import { useTheme } from '../../composants/useTheme'
import { notificationsPossibles, permission, activerNotifications } from '../../lib/notifications'
import { notifier } from '../../composants/Dialogues'

const AVANCE_MINUTES = 15  // le bouton s'active 15 min avant le début

function etatCours(h, maintenant) {
  const debut = moment(h.date, h.heure_debut)
  const fin = moment(h.date, h.heure_fin)
  const ouverture = new Date(debut.getTime() - AVANCE_MINUTES * 60_000)
  if (maintenant > fin) return 'termine'
  if (maintenant >= debut) return 'en-cours'
  if (maintenant >= ouverture) return 'bientot'
  return 'a-venir'
}

export default function EspaceEtudiant() {
  const navigate = useNavigate()
  const enLigne = useEnLigne()
  const [profil, setProfil] = useState(null)
  const [horaires, setHoraires] = useState([])
  const [majLe, setMajLe] = useState(null)
  const [chargement, setChargement] = useState(true)
  const [maintenant, setMaintenant] = useState(new Date())
  const [rejoints, setRejoints] = useState({})
  const [params, setParams] = useSearchParams()
  const [theme, basculerTheme] = useTheme()
  const [notif, setNotif] = useState(permission())
  const onglet = params.get('onglet') || 'cours'
  const fil = onglet === 'messages' ? params.get('fil') : null
  const setOnglet = (o) => setParams(o === 'cours' ? {} : { onglet: o }, { replace: true })
  const [feries, setFeries] = useState([])

  const messagerie = useMessagesEtudiant(profil, enLigne)

  // Ouvrir / fermer une discussion (le bouton « retour » du téléphone fonctionne aussi)
  const ouvrirFil = (f) => setParams({ onglet: 'messages', fil: f })
  const fermerFil = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else setParams({ onglet: 'messages' }, { replace: true })
  }

  const deconnecter = useCallback(async (message) => {
    if (message) sessionStorage.setItem('isipa-message', message)
    await desactiverNotifications()
    await viderCache(['etudiant-profil', 'etudiant-horaires', 'etudiant-messages', 'etudiant-replays'])
    ecrireRole(null)
    try { await supabase.auth.signOut({ scope: 'local' }) } catch { /* hors ligne */ }
    navigate('/connexion', { replace: true })
  }, [navigate])

  // 1. Afficher tout de suite les données de l'appareil
  useEffect(() => {
    (async () => {
      const p = await lireCache('etudiant-profil')
      const h = await lireCache('etudiant-horaires')
      const f = await lireCache('jours-feries')
      if (f) setFeries(f.valeur)
      if (p) setProfil(p.valeur)
      if (h) { setHoraires(h.valeur); setMajLe(h.enregistre_le) }
      setChargement(false)
    })()
  }, [])

  // 2. Mettre à jour depuis le serveur quand le réseau est là
  const actualiser = useCallback(async () => {
    if (!navigator.onLine) return
    const { data: sess } = await supabase.auth.getSession()
    if (!sess.session) return deconnecter('Votre session a expiré. Reconnectez-vous avec votre nom et votre code.')

    const { data: p, error: errP } = await supabase.rpc('mon_profil')
    if (errP) {
      if (estErreurReseau(errP)) return
      return deconnecter('Votre session a expiré. Reconnectez-vous avec votre nom et votre code.')
    }
    if (!p) {
      return deconnecter('Vous avez été déconnecté : votre compte a été ouvert sur un autre appareil, ' +
        'votre code a changé ou votre compte a été désactivé.')
    }
    setProfil(p)
    await ecrireCache('etudiant-profil', p)
    verifierNotifications()

    const aujourdhui = dateISO()
    const { data: h, error: errH } = await supabase.from('horaires')
      .select('id, date, heure_debut, heure_fin, intitule_cours, enseignant')
      .gte('date', ajouterJours(aujourdhui, -1))
      .lte('date', ajouterJours(aujourdhui, 14))
      .order('date').order('heure_debut')
    if (!errH) {
      setHoraires(h)
      await ecrireCache('etudiant-horaires', h)
      setMajLe(new Date().toISOString())
    }
    chargerFeries().then((f) => { setFeries(f); ecrireCache('jours-feries', f) }).catch(() => {})
    envoyerFile()
  }, [deconnecter])

  useEffect(() => { actualiser() }, [actualiser, enLigne])

  // 3. Rafraîchir l'état des boutons chaque 30 s
  useEffect(() => {
    const t = setInterval(() => setMaintenant(new Date()), 30_000)
    const visible = () => { if (document.visibilityState === 'visible') { setMaintenant(new Date()); actualiser() } }
    document.addEventListener('visibilitychange', visible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', visible) }
  }, [actualiser])

  const parJour = useMemo(() => {
    const aujourdhui = dateISO(maintenant)
    const groupes = {}
    for (const h of horaires) {
      if (h.date < aujourdhui && etatCours(h, maintenant) === 'termine') continue
      ;(groupes[h.date] ||= []).push(h)
    }
    return Object.entries(groupes)
  }, [horaires, maintenant])

  function rejoindre(h) {
    const lien = profil?.promotion?.lien_meet
    if (!lien) return
    // ouvrir Meet d'abord (sinon le navigateur peut bloquer la fenêtre)
    window.open(lien, '_blank', 'noopener')
    setRejoints((r) => ({ ...r, [h.id]: true }))
    mettreEnFile({
      table: 'clics_rejoindre',
      ligne: { id: crypto.randomUUID(), etudiant_id: profil.id, horaire_id: h.id, horodatage: new Date().toISOString() },
    })
  }

  if (lireRole() !== 'etudiant') return <Navigate to="/connexion" replace />
  if (chargement) return <main className="page-etroite"><p className="aide centre" style={{ marginTop: 40 }}>Chargement…</p></main>

  const aujourdhui = dateISO(maintenant)
  const lien = profil?.promotion?.lien_meet
  // Le cours mis en avant : celui en cours, sinon celui qui commence dans moins de 15 minutes
  const vedette = horaires.find((h) => h.date === aujourdhui && etatCours(h, maintenant) === 'en-cours')
    || horaires.find((h) => h.date === aujourdhui && etatCours(h, maintenant) === 'bientot')
  const avancement = vedette && etatCours(vedette, maintenant) === 'en-cours'
    ? Math.min(100, Math.round(((maintenant - moment(vedette.date, vedette.heure_debut)) /
        (moment(vedette.date, vedette.heure_fin) - moment(vedette.date, vedette.heure_debut))) * 100))
    : 0

  const BoutonRejoindre = ({ h }) => (
    <button className="bouton jaune plein" disabled={!enLigne || !lien} onClick={() => rejoindre(h)}>
      <Icone nom="lecture" /> {rejoints[h.id] ? 'Rejoindre à nouveau' : 'Rejoindre le cours'}
    </button>
  )

  return (
    <main className="page-etroite">
      <header className="etu-barre entree">
        <img src={LOGO} alt="" />
        <div className="qui">
          <div className="nom">{profil?.nom ?? '…'}</div>
          {profil?.filiere && <span className="pastille jaune">{profil.filiere}</span>}{' '}
          <span className="sous">{profil?.promotion?.nom ?? ''}</span>
        </div>
        <IndicateurHorsLigne compact />
        <BoutonTheme />
      </header>

      {onglet === 'cours' && (
        <div className="cascade" key="cours">
          {!profil && !enLigne && (
            <div className="avertissement"><Icone nom="horsligne" /> Connectez-vous une première fois à Internet pour charger vos horaires.</div>
          )}

          {vedette && (
            <section className="hero">
              <span className={`direct ${etatCours(vedette, maintenant) === 'en-cours' ? '' : 'bientot'}`}>
                {etatCours(vedette, maintenant) === 'en-cours' ? 'EN COURS' : 'COMMENCE BIENTÔT'}
              </span>
              <h2>{vedette.intitule_cours}</h2>
              <p className="sous">{heureCourte(vedette.heure_debut)} – {heureCourte(vedette.heure_fin)}{vedette.enseignant ? ` · ${vedette.enseignant}` : ''}</p>
              <div className="progression" aria-label="Avancement du cours"><div style={{ width: `${avancement}%` }} /></div>
              <BoutonRejoindre h={vedette} />
              {!enLigne && <p className="sous" style={{ marginTop: 8, marginBottom: 0 }}>Connexion Internet nécessaire pour rejoindre.</p>}
              {enLigne && !lien && <p className="sous" style={{ marginTop: 8, marginBottom: 0 }}>Lien du cours pas encore disponible.</p>}
            </section>
          )}

          {parJour.length === 0 && profil && (
            <div className="carte vide"><Icone nom="calendrier" /><div>Aucun cours prévu dans les 2 prochaines semaines.</div></div>
          )}

          {parJour.map(([date, cours]) => {
            const liste = cours.filter((h) => h !== vedette)
            if (liste.length === 0) return null
            return (
              <section key={date}>
                <p className={`jour-titre ${date === aujourdhui ? 'aujourdhui' : ''}`}>
                  {date === aujourdhui ? "Aujourd'hui — " : ''}{dateLongue(date)}
                </p>
                {ferieDuJour(date, feries) && <p className="pastille rouge" style={{ marginBottom: 10 }}><Icone nom="calendrier" />Jour férié : {ferieDuJour(date, feries).nom}</p>}
                {liste.map((h) => {
                  const etat = etatCours(h, maintenant)
                  return (
                    <article key={h.id} className={`carte cours ${etat === 'termine' ? 'termine' : ''}`}>
                      <div className="heure"><strong>{heureCourte(h.heure_debut)}</strong><span>{heureCourte(h.heure_fin)}</span></div>
                      <div className="infos">
                        <strong>{h.intitule_cours}</strong>
                        {h.enseignant && <span className="sous" style={{ fontSize: '.84rem' }}>{h.enseignant}</span>}
                      </div>
                      {etat === 'termine' && <span className="etat fini">Terminé</span>}
                      {etat === 'a-venir' && <span className="etat avenir">{date === aujourdhui ? heureCourte(h.heure_debut) : (date === ajouterJours(aujourdhui, 1) ? 'Demain' : 'À venir')}</span>}
                      {(etat === 'en-cours' || etat === 'bientot') && <div className="rejoindre"><BoutonRejoindre h={h} /></div>}
                    </article>
                  )
                })}
              </section>
            )
          })}

          {majLe && <p className="aide centre" style={{ marginTop: 14 }}>Mis à jour le {dateHeure(majLe)}</p>}
          <div style={{ marginTop: 14 }}><Installer /></div>
          <CarteAide role="etudiant" onOuvrir={() => setOnglet('aide')} />
        </div>
      )}

      {onglet === 'aide' && (
        <div className="cascade" key="aide">
          <div className="titre-onglet"><h2>Assistance vidéo</h2></div>
          <AssistanceVideo role="etudiant" />
        </div>
      )}

      {onglet === 'compte' && (
        <div className="cascade compte-etu" key="compte">
          <div className="titre-onglet"><h2>Mon compte</h2></div>
          <div className="carte pad">
            <div className="ligne-compte"><Icone nom="compte" /><div><strong>{profil?.nom}</strong><small>{[profil?.promotion?.nom, profil?.filiere].filter(Boolean).join(' · ')}</small></div></div>
            <div className="ligne-compte"><Icone nom={theme === 'sombre' ? 'soleil' : 'lune'} /><div><strong>Couleur de l'écran</strong><small>{theme === 'sombre' ? 'Fond sombre' : 'Fond blanc'}</small></div>
              <button className="bouton petit" onClick={basculerTheme}>{theme === 'sombre' ? 'Passer au blanc' : 'Passer au sombre'}</button></div>
            {notificationsPossibles() && (
              <div className="ligne-compte"><Icone nom="cloche" /><div><strong>Notifications</strong>
                <small>{notif === 'granted' ? 'Activées sur ce téléphone' : notif === 'denied' ? 'Bloquées : autorisez-les dans les réglages du navigateur' : 'Pour être prévenu des messages et des cours'}</small></div>
                {notif === 'default' && <button className="bouton jaune petit" onClick={async () => { const r = await activerNotifications(); setNotif(permission()); notifier(r.ok ? 'Notifications activées.' : r.erreur, r.ok ? 'succes' : 'erreur') }}>Activer</button>}
              </div>
            )}
            <div className="ligne-compte"><Icone nom="bouclier" /><div><strong>Un seul téléphone à la fois</strong><small>Si vous vous connectez sur un autre appareil, celui-ci sera déconnecté.</small></div></div>
          </div>
          <div style={{ marginTop: 14 }}><Installer /></div>
          <CarteAide role="etudiant" onOuvrir={() => setOnglet('aide')} />
          <button className="bouton plein danger" style={{ marginTop: 14 }} onClick={() => deconnecter()}><Icone nom="sortie" />Se déconnecter</button>
        </div>
      )}

      {onglet === 'replays' && <ReplaysEtudiant enLigne={enLigne} />}

      {onglet === 'messages' && (
        <MessagesEtudiant profil={profil} donnees={messagerie} fil={fil} ouvrirFil={ouvrirFil} fermerFil={fermerFil} />
      )}

      <BarreBas
        gauche={[
          { cle: 'cours', libelle: 'Cours', icone: 'calendrier', actif: onglet === 'cours', action: () => setOnglet('cours') },
          { cle: 'replays', libelle: 'Replays', icone: 'casque', actif: onglet === 'replays', action: () => setOnglet('replays') },
        ]}
        droite={[
          { cle: 'messages', libelle: 'Messages', icone: 'bulle', actif: onglet === 'messages', badge: messagerie.nonLus, action: () => setOnglet('messages') },
          { cle: 'compte', libelle: 'Compte', icone: 'compte', actif: onglet === 'compte', action: () => setOnglet('compte') },
        ]}
        vedette={vedette ? (fermer) => (
          <section className="hero">
            <span className={`direct ${etatCours(vedette, maintenant) === 'en-cours' ? '' : 'bientot'}`}>
              {etatCours(vedette, maintenant) === 'en-cours' ? 'EN COURS' : 'COMMENCE BIENTÔT'}
            </span>
            <h2>{vedette.intitule_cours}</h2>
            <p className="sous">{heureCourte(vedette.heure_debut)} – {heureCourte(vedette.heure_fin)}</p>
            <button className="bouton jaune plein" disabled={!enLigne || !lien} onClick={() => { fermer(); rejoindre(vedette) }}>
              <Icone nom="lecture" /> Rejoindre le cours
            </button>
          </section>
        ) : null}
        eventail={[
          { cle: 'chef', libelle: 'Écrire au chef', icone: 'bulle', badge: messagerie.nonLusPrives.length, action: () => ouvrirFil('chef') },
          { cle: 'annonces', libelle: 'Annonces', icone: 'annonce', badge: messagerie.nonLusAnnonces.length, action: () => ouvrirFil('annonces') },
          { cle: 'aide', libelle: 'Assistance vidéo', icone: 'lecture', action: () => setOnglet('aide') },
          { cle: 'telecharges', libelle: 'Mes cours téléchargés', icone: 'telecharger', action: () => setOnglet('replays') },
          { cle: 'theme', libelle: theme === 'sombre' ? 'Fond blanc' : 'Fond sombre', icone: theme === 'sombre' ? 'soleil' : 'lune', action: basculerTheme },
          { cle: 'sortie', libelle: 'Se déconnecter', icone: 'sortie', danger: true, action: () => deconnecter() },
        ]}
      />
    </main>
  )
}
