import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { NOM_APP, INITIALES_APP } from '../../config'
import { supabase, appelerFonction } from '../../lib/supabase'
import { formaterSaisieCode, codeValide } from '../../lib/codes'
import { idAppareil, demanderStockagePersistant } from '../../lib/horsligne'
import { ecrireRole } from '../../lib/session'
import Installer from '../../composants/Installer'

export default function ConnexionEtudiant() {
  const navigate = useNavigate()
  const [nom, setNom] = useState('')
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const message = sessionStorage.getItem('isipa-message')

  async function seConnecter(e) {
    e.preventDefault()
    setErreur('')
    sessionStorage.removeItem('isipa-message')
    if (!nom.trim()) return setErreur('Saisissez votre nom complet.')
    if (!codeValide(code)) return setErreur('Le code doit contenir 2 lettres et 4 chiffres (ex. AB-1234).')

    setEnvoi(true)
    const { data, erreur: err } = await appelerFonction('connexion', { nom, code, appareil: idAppareil() })
    if (err) { setEnvoi(false); return setErreur(err) }

    const { error } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    })
    setEnvoi(false)
    if (error) return setErreur('Connexion impossible. Réessayez.')
    ecrireRole('etudiant')
    demanderStockagePersistant()
    navigate('/etudiant', { replace: true })
  }

  return (
    <main className="page etroite">
      <header className="marque">
        <div className="logo">{INITIALES_APP}</div>
        <h1>{NOM_APP}</h1>
        <p className="sous-titre">Espace étudiant</p>
      </header>

      {message && <div className="carte alerte">{message}</div>}

      <form className="carte" onSubmit={seConnecter} noValidate>
        <label>
          Nom complet
          <input
            type="text" value={nom} onChange={(e) => setNom(e.target.value)}
            autoComplete="name" autoCapitalize="characters" placeholder="Ex. MUKENDI KABONGO Jean"
          />
          <span className="aide">Tel qu'il figure sur la liste. L'ordre des mots et les accents n'ont pas d'importance.</span>
        </label>
        <label>
          Code d'accès
          <input
            type="text" value={code} onChange={(e) => setCode(formaterSaisieCode(e.target.value))}
            autoComplete="off" autoCapitalize="characters" spellCheck="false"
            placeholder="AB-1234" className="champ-code" inputMode="text" maxLength={7}
          />
          <span className="aide">Reçu du chef de section. Code perdu ? Demandez-en un nouveau.</span>
        </label>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button className="bouton principal plein" disabled={envoi}>
          {envoi ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>

      <Installer />

      <p className="pied">
        <Link to="/chef/connexion">Espace chef de section</Link>
      </p>
    </main>
  )
}
