import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { NOM_APP, NOM_COURT, LOGO } from '../../config'
import { supabase } from '../../lib/supabase'
import { ecrireRole } from '../../lib/session'
import Icone from '../../composants/Icone'
import IndicateurHorsLigne from '../../composants/IndicateurHorsLigne'
import BoutonTheme from '../../composants/BoutonTheme'
import ChangerMotDePasse from './ChangerMotDePasse'
import { nombreNonLusChef, ecouterTempsReel } from '../../lib/messagerie'
import { verifierNotifications, desactiverNotifications } from '../../lib/notifications'
import * as E from '../../lib/enregistreur'
import { notifier } from '../../composants/Dialogues'
import BarreBas from '../../composants/BarreBas'
import { useTheme } from '../../composants/useTheme'

// mobile : affiché dans la barre du bas (sinon dans « Plus »)
const MENU = [
  { to: '/chef/tableau', nom: 'Tableau de bord', court: 'Accueil', icone: 'tableau', mobile: true },
  { to: '/chef/etudiants', nom: 'Étudiants', court: 'Étudiants', icone: 'etudiants', mobile: true },
  { to: '/chef/horaires', nom: 'Horaires', court: 'Horaires', icone: 'calendrier', mobile: true },
  { to: '/chef/messages', nom: 'Messages', court: 'Messages', icone: 'bulle', mobile: true, badge: true },
  { to: '/chef/replays', nom: 'Replays', court: 'Replays', icone: 'casque', mobile: false },
  { to: '/chef/promotions', nom: 'Promotions', court: 'Promotions', icone: 'promotion', mobile: false },
]

// Cadre commun des pages du chef de section + contrôle d'accès
export default function DispositionChef() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [pret, setPret] = useState(false)
  const [mdpProvisoire, setMdpProvisoire] = useState(false)
  const [principal, setPrincipal] = useState(false)
  const [email, setEmail] = useState('')
  const [theme, basculerTheme] = useTheme()
  const [nonLus, setNonLus] = useState(0)
  const [rec, setRec] = useState(E.lireEtat())

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return navigate('/chef/connexion', { replace: true })
      setEmail(data.session.user?.email ?? '')
      const { data: chef } = await supabase.rpc('suis_je_chef')
      if (chef === false) return navigate('/chef/connexion', { replace: true })
      const [{ data: provisoire }, { data: estPrincipal }] = await Promise.all([
        supabase.rpc('chef_doit_changer_mdp'),
        supabase.rpc('est_chef_principal'),
      ])
      setMdpProvisoire(provisoire === true)
      setPrincipal(estPrincipal === true)
      setPret(true)
    })()
  }, [navigate])


  // Messages non lus (badge) : temps réel + vérification chaque minute
  useEffect(() => {
    if (!pret) return
    const compter = () => { if (navigator.onLine) nombreNonLusChef().then(setNonLus).catch(() => {}) }
    compter()
    verifierNotifications()
    const arret = ecouterTempsReel(() => setTimeout(compter, 600))
    const t = setInterval(() => { if (document.visibilityState === 'visible') compter() }, 60_000)
    return () => { arret(); clearInterval(t) }
  }, [pret, pathname])

  // Enregistrement en cours : pastille « REC » visible sur toutes les pages
  useEffect(() => E.abonner(setRec), [])

  async function deconnecter() {
    if (E.enCours()) return notifier("Arrêtez d'abord l'enregistrement en cours (page Replays).", 'erreur')
    await desactiverNotifications()
    ecrireRole(null)
    try { await supabase.auth.signOut({ scope: 'local' }) } catch { /* hors ligne */ }
    navigate('/chef/connexion', { replace: true })
  }

  if (!pret) return <main className="page-etroite"><p className="aide centre" style={{ marginTop: 40 }}>Vérification de la session…</p></main>

  // Première connexion avec un mot de passe provisoire : changement obligatoire avant tout accès
  if (mdpProvisoire) {
    return (
      <main className="page-etroite">
        <div className="connexion-ecran cascade">
          <img className="blason" src={LOGO} alt="Blason ISIPA-IDIOFA" />
          <h1 className="titre-app"><span>{NOM_COURT}</span></h1>
          <ChangerMotDePasse obligatoire onTermine={() => setTimeout(() => setMdpProvisoire(false), 1200)} />
          <p className="centre"><button className="bouton lien" onClick={deconnecter}>Déconnexion</button></p>
        </div>
      </main>
    )
  }

  const initiales = (email.split('@')[0].replace(/[^a-z]/gi, '').slice(0, 2) || 'CS').toUpperCase()

  return (
    <div className="chef-app">
      {/* ---------- Menu latéral (ordinateur) ---------- */}
      <aside className="lateral">
        <div className="marque">
          <img src={LOGO} alt="" />
          <div><strong>{NOM_COURT}</strong><small>Chef de section{principal ? ' principal' : ''}</small></div>
        </div>
        {MENU.map((m) => (
          <NavLink key={m.to} to={m.to} className={({ isActive }) => `lien-menu ${isActive || pathname.startsWith(m.to) ? 'active' : ''}`}>
            <Icone nom={m.icone} />{m.nom}{m.badge && nonLus > 0 && <b className="badge-menu">{nonLus > 99 ? '99+' : nonLus}</b>}
          </NavLink>
        ))}
        {principal && <NavLink to="/chef/chefs" className="lien-menu"><Icone nom="bouclier" />Chefs de section</NavLink>}
        <NavLink to="/chef/aide" className={({ isActive }) => `lien-menu ${isActive ? 'active' : ''}`}><Icone nom="lecture" />Assistance vidéo</NavLink>
        <div className="bas">
          <div className="qui-chef"><span className="avatar">{initiales}</span><div><strong>{email}</strong><small>{NOM_APP}</small></div></div>
          <IndicateurHorsLigne className="plein" />
          <NavLink to="/chef/compte" className="lien-menu"><Icone nom="compte" />Mon compte</NavLink>
          <BoutonTheme avecTexte className="lien-menu" />
          <button className="lien-menu" onClick={deconnecter}><Icone nom="sortie" />Déconnexion</button>
        </div>
      </aside>

      <div style={{ minWidth: 0 }}>
        {/* ---------- En-tête (téléphone) ---------- */}
        <header className="entete-mobile">
          <img src={LOGO} alt="" /><strong>{NOM_COURT}</strong>
          <IndicateurHorsLigne compact />
          <BoutonTheme />
        </header>

        <main className="chef-principal">
          <div key={pathname} className="entree"><Outlet context={{ principal }} /></div>
        </main>
      </div>

      {/* ---------- Barre du bas (téléphone), façon FALCORA ---------- */}
      <BarreBas
        gauche={[
          { cle: 'tableau', libelle: 'Accueil', icone: 'tableau', actif: pathname.startsWith('/chef/tableau'), action: () => navigate('/chef/tableau') },
          { cle: 'etudiants', libelle: 'Étudiants', icone: 'etudiants', actif: pathname.startsWith('/chef/etudiants'), action: () => navigate('/chef/etudiants') },
        ]}
        droite={[
          { cle: 'horaires', libelle: 'Horaires', icone: 'calendrier', actif: pathname.startsWith('/chef/horaires'), action: () => navigate('/chef/horaires') },
          { cle: 'messages', libelle: 'Messages', icone: 'bulle', actif: pathname.startsWith('/chef/messages'), badge: nonLus, action: () => navigate('/chef/messages') },
        ]}
        vedette={rec.statut === 'enregistre' || rec.statut === 'finalisation' ? (fermer) => (
          <button className="pilule-rec" style={{ position: 'static', width: '100%', justifyContent: 'center' }} onClick={() => { fermer(); navigate('/chef/replays') }}>
            <span className="rec-point" />Enregistrement en cours · {E.formatTemps(rec.secondesTotal)}
          </button>
        ) : null}
        eventail={[
          { cle: 'enregistrer', libelle: 'Enregistrer un cours', icone: 'micro', action: () => navigate('/chef/replays?onglet=enregistrer') },
          { cle: 'replays', libelle: 'Replays', icone: 'casque', action: () => navigate('/chef/replays?onglet=liste') },
          { cle: 'promotions', libelle: 'Promotions', icone: 'promotion', action: () => navigate('/chef/promotions') },
          principal ? { cle: 'chefs', libelle: 'Chefs de section', icone: 'bouclier', action: () => navigate('/chef/chefs') } : null,
          { cle: 'aide', libelle: 'Assistance vidéo', icone: 'lecture', action: () => navigate('/chef/aide') },
          { cle: 'compte', libelle: 'Mon compte', icone: 'compte', action: () => navigate('/chef/compte') },
          { cle: 'theme', libelle: theme === 'sombre' ? 'Fond blanc' : 'Fond sombre', icone: theme === 'sombre' ? 'soleil' : 'lune', action: basculerTheme },
          { cle: 'sortie', libelle: 'Déconnexion', icone: 'sortie', danger: true, action: deconnecter },
        ]}
      />

      {(rec.statut === 'enregistre' || rec.statut === 'finalisation') && !pathname.startsWith('/chef/replays') && (
        <button className="pilule-rec" onClick={() => navigate('/chef/replays')} aria-label="Enregistrement en cours">
          <span className="rec-point" />REC {E.formatTemps(rec.secondesTotal)}
        </button>
      )}

    </div>
  )
}
