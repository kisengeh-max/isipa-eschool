import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { NOM_COURT, LOGO } from '../../config'
import IndicateurHorsLigne from '../../composants/IndicateurHorsLigne'
import BoutonTheme from '../../composants/BoutonTheme'
import { supabase } from '../../lib/supabase'
import { ecrireRole } from '../../lib/session'

// Connexion du chef de section : email + mot de passe
export default function ConnexionChef() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function seConnecter(e) {
    e.preventDefault()
    setErreur('')
    if (!navigator.onLine) return setErreur('Pas de connexion Internet. Réessayez quand le réseau revient.')
    setEnvoi(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse })
      if (error) {
        if (/rate|too many/i.test(error.message)) throw new Error('Trop de tentatives. Patientez quelques minutes.')
        throw new Error('Email ou mot de passe incorrect.')
      }
      const { data: chef } = await supabase.rpc('suis_je_chef')
      if (!chef) {
        await supabase.auth.signOut({ scope: 'local' })
        throw new Error("Ce compte n'est pas un compte chef de section.")
      }
      ecrireRole('chef')
      navigate('/chef/tableau', { replace: true })
    } catch (err) {
      setErreur(err.message || 'Connexion impossible.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <main className="page-etroite">
      <div className="coin-haut" style={{ display: 'flex', gap: 8 }}>
        <IndicateurHorsLigne />
        <BoutonTheme />
      </div>
      <div className="connexion-ecran cascade">
        <img className="blason" src={LOGO} alt="Blason ISIPA-IDIOFA" />
        <div>
          <h1 className="titre-app"><span>{NOM_COURT}</span></h1>
          <p className="sous centre" style={{ marginTop: 8 }}>Espace chef de section</p>
        </div>

        <form className="carte" onSubmit={seConnecter}>
          <label>Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="exemple@gmail.com" required />
          </label>
          <label>Mot de passe
            <input type={voir ? 'text' : 'password'} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete="current-password" required />
          </label>
          <label className="case">
            <input type="checkbox" checked={voir} onChange={(e) => setVoir(e.target.checked)} />
            Afficher le mot de passe
          </label>
          {erreur && <p className="erreur marge" role="alert">{erreur}</p>}
          <button className="bouton jaune plein" disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
        </form>

        <p className="aide centre">Sur vos appareils personnels, inutile de vous déconnecter : vous restez connecté.</p>
        <p className="centre"><Link to="/connexion" className="bouton lien">Espace étudiant</Link></p>
      </div>
    </main>
  )
}
