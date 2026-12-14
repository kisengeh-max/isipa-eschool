import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { NOM_APP, INITIALES_APP } from '../../config'
import { supabase } from '../../lib/supabase'
import { ecrireRole } from '../../lib/session'
import ChangerMotDePasse from './ChangerMotDePasse'

// Cadre commun des pages du chef de section + contrôle d'accès
export default function DispositionChef() {
  const navigate = useNavigate()
  const [pret, setPret] = useState(false)
  const [mdpProvisoire, setMdpProvisoire] = useState(false)

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return navigate('/chef/connexion', { replace: true })
      const { data: chef } = await supabase.rpc('suis_je_chef')
      if (chef === false) return navigate('/chef/connexion', { replace: true })
      const { data: provisoire } = await supabase.rpc('chef_doit_changer_mdp')
      setMdpProvisoire(provisoire === true)
      setPret(true)
    })()
  }, [navigate])

  async function deconnecter() {
    ecrireRole(null)
    try { await supabase.auth.signOut({ scope: 'local' }) } catch { /* hors ligne */ }
    navigate('/chef/connexion', { replace: true })
  }

  if (!pret) return <main className="page"><p className="aide">Vérification de la session…</p></main>

  // Première connexion avec un mot de passe provisoire : changement obligatoire avant tout accès
  if (mdpProvisoire) {
    return (
      <main className="page etroite">
        <header className="marque">
          <div className="logo">{INITIALES_APP}</div>
          <h1>{NOM_APP}</h1>
          <p className="sous-titre">Espace chef de section</p>
        </header>
        <ChangerMotDePasse obligatoire onTermine={() => setTimeout(() => setMdpProvisoire(false), 1200)} />
        <p className="pied"><button className="bouton lien" onClick={deconnecter}>Déconnexion</button></p>
      </main>
    )
  }

  return (
    <div className="chef">
      <header className="barre-chef">
        <strong className="titre-barre">{NOM_APP}</strong>
        <nav>
          <NavLink to="/chef/tableau">Tableau de bord</NavLink>
          <NavLink to="/chef/etudiants">Étudiants</NavLink>
          <NavLink to="/chef/horaires">Horaires</NavLink>
          <NavLink to="/chef/promotions">Promotions</NavLink>
          <NavLink to="/chef/chefs">Chefs de section</NavLink>
          <NavLink to="/chef/compte">Mon compte</NavLink>
        </nav>
        <button className="bouton lien clair" onClick={deconnecter}>Déconnexion</button>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
