import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { NOM_APP, INITIALES_APP } from '../../config'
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
    <main className="page etroite">
      <header className="marque">
        <div className="logo">{INITIALES_APP}</div>
        <h1>{NOM_APP}</h1>
        <p className="sous-titre">Espace chef de section</p>
      </header>

      <form className="carte" onSubmit={seConnecter}>
        <label>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label>Mot de passe
          <input type={voir ? 'text' : 'password'} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete="current-password" required />
        </label>
        <label className="case">
          <input type="checkbox" checked={voir} onChange={(e) => setVoir(e.target.checked)} />
          Afficher le mot de passe
        </label>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button className="bouton principal plein" disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
      </form>

      <p className="aide">Sur vos appareils personnels, inutile d'appuyer sur « Déconnexion » : vous resterez connecté.</p>
      <p className="pied"><Link to="/connexion">← Espace étudiant</Link></p>
    </main>
  )
}
