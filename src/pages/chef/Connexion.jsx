import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { ecrireRole } from '../../lib/session'

// Connexion du chef de section : email + mot de passe, puis validation en 2 étapes (application d'authentification)
export default function ConnexionChef() {
  const navigate = useNavigate()
  const [etape, setEtape] = useState('identifiants') // identifiants | verification | inscription
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [codeOtp, setCodeOtp] = useState('')
  const [facteur, setFacteur] = useState(null) // { id, qr, secret }
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function terminer() {
    ecrireRole('chef')
    navigate('/chef/tableau', { replace: true })
  }

  async function etapeSuivante() {
    const { data: aal, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (error) throw error
    if (aal.currentLevel === 'aal2') return terminer()

    const { data: liste } = await supabase.auth.mfa.listFactors()
    const verifie = liste?.totp?.find((f) => f.status === 'verified')
    if (verifie) {
      setFacteur({ id: verifie.id })
      return setEtape('verification')
    }
    // Première connexion : configurer la validation en 2 étapes
    for (const f of liste?.all ?? []) {
      if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    }
    const { data: ins, error: errIns } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'ISIPA IDIOFA' })
    if (errIns) throw errIns
    setFacteur({ id: ins.id, qr: ins.totp.qr_code, secret: ins.totp.secret })
    setEtape('inscription')
  }

  async function seConnecter(e) {
    e.preventDefault()
    setErreur('')
    setEnvoi(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse })
      if (error) throw new Error('Email ou mot de passe incorrect.')
      const { data: chef } = await supabase.rpc('suis_je_chef')
      if (!chef) {
        await supabase.auth.signOut({ scope: 'local' })
        throw new Error("Ce compte n'est pas un compte chef de section.")
      }
      await etapeSuivante()
    } catch (err) {
      setErreur(err.message || 'Connexion impossible.')
    } finally {
      setEnvoi(false)
    }
  }

  async function verifier(e) {
    e.preventDefault()
    setErreur('')
    setEnvoi(true)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: facteur.id, code: codeOtp.replace(/\s/g, '') })
    setEnvoi(false)
    if (error) return setErreur('Code incorrect ou expiré. Réessayez avec le nouveau code.')
    terminer()
  }

  return (
    <main className="page etroite">
      <header className="marque">
        <div className="logo">II</div>
        <h1>ISIPA IDIOFA</h1>
        <p className="sous-titre">Espace chef de section</p>
      </header>

      {etape === 'identifiants' && (
        <form className="carte" onSubmit={seConnecter}>
          <label>Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </label>
          <label>Mot de passe
            <input type="password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete="current-password" required />
          </label>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <button className="bouton principal plein" disabled={envoi}>{envoi ? 'Connexion…' : 'Continuer'}</button>
        </form>
      )}

      {etape === 'inscription' && facteur && (
        <form className="carte" onSubmit={verifier}>
          <h2>Activer la validation en 2 étapes</h2>
          <ol className="etapes">
            <li>Installez <strong>Google Authenticator</strong> (ou une application équivalente) sur votre téléphone.</li>
            <li>Dans l'application, ajoutez un compte en scannant ce QR code :</li>
          </ol>
          <img className="qr" src={facteur.qr} alt="QR code de configuration" />
          <p className="aide">Impossible de scanner ? Saisissez cette clé : <code className="secret">{facteur.secret}</code></p>
          <label>3. Code à 6 chiffres affiché par l'application
            <input inputMode="numeric" value={codeOtp} onChange={(e) => setCodeOtp(e.target.value)} maxLength={7} autoComplete="one-time-code" required />
          </label>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <button className="bouton principal plein" disabled={envoi}>Activer</button>
        </form>
      )}

      {etape === 'verification' && (
        <form className="carte" onSubmit={verifier}>
          <h2>Validation en 2 étapes</h2>
          <label>Code à 6 chiffres de votre application d'authentification
            <input inputMode="numeric" value={codeOtp} onChange={(e) => setCodeOtp(e.target.value)} maxLength={7} autoComplete="one-time-code" autoFocus required />
          </label>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <button className="bouton principal plein" disabled={envoi}>Valider</button>
        </form>
      )}

      <p className="pied"><Link to="/connexion">← Espace étudiant</Link></p>
    </main>
  )
}
