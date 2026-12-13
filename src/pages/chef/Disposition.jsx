import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { ecrireRole } from '../../lib/session'

// Cadre commun des pages du chef de section + contrôle d'accès
export default function DispositionChef() {
  const navigate = useNavigate()
  const [pret, setPret] = useState(false)

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return navigate('/chef/connexion', { replace: true })
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal?.currentLevel !== 'aal2') return navigate('/chef/connexion', { replace: true })
      setPret(true)
    })()
  }, [navigate])

  async function deconnecter() {
    ecrireRole(null)
    try { await supabase.auth.signOut({ scope: 'local' }) } catch { /* hors ligne */ }
    navigate('/chef/connexion', { replace: true })
  }

  if (!pret) return <main className="page"><p className="aide">Vérification de la session…</p></main>

  return (
    <div className="chef">
      <header className="barre-chef">
        <strong className="titre-barre">ISIPA IDIOFA</strong>
        <nav>
          <NavLink to="/chef/tableau">Tableau de bord</NavLink>
          <NavLink to="/chef/etudiants">Étudiants</NavLink>
          <NavLink to="/chef/horaires">Horaires</NavLink>
          <NavLink to="/chef/promotions">Promotions</NavLink>
        </nav>
        <button className="bouton lien clair" onClick={deconnecter}>Déconnexion</button>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
