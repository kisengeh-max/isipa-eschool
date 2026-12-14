import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { supabase, estErreurReseau } from '../../lib/supabase'
import { lireCache, ecrireCache, viderCache, mettreEnFile, envoyerFile } from '../../lib/horsligne'
import { lireRole, ecrireRole } from '../../lib/session'
import { dateISO, ajouterJours, dateLongue, heureCourte, moment, dateHeure } from '../../lib/dates'
import { useEnLigne } from '../../composants/useEnLigne'
import Installer from '../../composants/Installer'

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

  const deconnecter = useCallback(async (message) => {
    if (message) sessionStorage.setItem('isipa-message', message)
    await viderCache(['etudiant-profil', 'etudiant-horaires'])
    ecrireRole(null)
    try { await supabase.auth.signOut({ scope: 'local' }) } catch { /* hors ligne */ }
    navigate('/connexion', { replace: true })
  }, [navigate])

  // 1. Afficher tout de suite les données de l'appareil
  useEffect(() => {
    (async () => {
      const p = await lireCache('etudiant-profil')
      const h = await lireCache('etudiant-horaires')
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
  if (chargement) return <main className="page"><p className="aide">Chargement…</p></main>

  const aujourdhui = dateISO(maintenant)

  return (
    <main className="page etroite">
      <header className="entete-espace">
        <div>
          <p className="sous-titre">{profil?.filiere ? `${profil.filiere} · ` : ''}{profil?.promotion?.nom ?? 'Ma promotion'}</p>
          <h1 className="nom-etudiant">{profil?.nom ?? '…'}</h1>
        </div>
        <button className="bouton lien" onClick={() => deconnecter()}>Déconnexion</button>
      </header>

      {!profil && !enLigne && (
        <div className="carte alerte">Connectez-vous une première fois à Internet pour charger vos horaires.</div>
      )}

      <h2>Mes cours</h2>
      {majLe && <p className="aide">Mis à jour le {dateHeure(majLe)}</p>}

      {parJour.length === 0 && profil && (
        <div className="carte vide">Aucun cours prévu dans les 2 prochaines semaines.</div>
      )}

      {parJour.map(([date, cours]) => (
        <section key={date} className="jour">
          <h3 className={date === aujourdhui ? 'aujourdhui' : ''}>
            {date === aujourdhui ? "Aujourd'hui — " : ''}{dateLongue(date)}
          </h3>
          {cours.map((h) => {
            const etat = etatCours(h, maintenant)
            const actif = etat === 'en-cours' || etat === 'bientot'
            return (
              <article key={h.id} className={`carte cours ${etat}`}>
                <div className="cours-infos">
                  <p className="cours-heure">{heureCourte(h.heure_debut)} – {heureCourte(h.heure_fin)}</p>
                  <p className="cours-titre">{h.intitule_cours}</p>
                  {h.enseignant && <p className="aide">{h.enseignant}</p>}
                  {etat === 'en-cours' && <span className="pastille verte">En cours</span>}
                  {etat === 'termine' && <span className="pastille grise">Terminé</span>}
                </div>
                {etat !== 'termine' && (
                  <button
                    className="bouton principal"
                    disabled={!actif || !enLigne || !profil?.promotion?.lien_meet}
                    onClick={() => rejoindre(h)}
                  >
                    {rejoints[h.id] ? 'Rejoindre à nouveau' : 'Rejoindre le cours'}
                  </button>
                )}
                {etat === 'a-venir' && <p className="aide">Disponible {AVANCE_MINUTES} min avant le début</p>}
                {actif && !enLigne && <p className="aide">Connexion Internet nécessaire pour rejoindre.</p>}
                {actif && enLigne && !profil?.promotion?.lien_meet && (
                  <p className="aide">Lien du cours pas encore disponible.</p>
                )}
              </article>
            )
          })}
        </section>
      ))}

      <Installer />
      <p className="pied aide">Replays, messages et présences : prochaines versions.</p>
    </main>
  )
}
