import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { NOM_COURT, LOGO } from '../../config'
import { supabase, appelerFonction } from '../../lib/supabase'
import { formaterSaisieCode, codeValide } from '../../lib/codes'
import { idAppareil, demanderStockagePersistant } from '../../lib/horsligne'
import { ecrireRole } from '../../lib/session'
import Installer from '../../composants/Installer'
import IndicateurHorsLigne from '../../composants/IndicateurHorsLigne'
import BoutonTheme from '../../composants/BoutonTheme'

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

    const { error } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token })
    setEnvoi(false)
    if (error) return setErreur('Connexion impossible. Réessayez.')
    ecrireRole('etudiant')
    demanderStockagePersistant()
    navigate('/etudiant', { replace: true })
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
          <p className="sous centre" style={{ marginTop: 8 }}>Espace étudiant</p>
        </div>

        {message && <div className="avertissement">{message}</div>}

        <form className="carte" onSubmit={seConnecter} noValidate>
          <label>Nom complet
            <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="name"
              autoCapitalize="characters" placeholder="Ex. MUKENDI KABONGO Jean" />
          </label>
          <label>Code d'accès
            <input type="text" value={code} onChange={(e) => setCode(formaterSaisieCode(e.target.value))}
              autoComplete="off" autoCapitalize="characters" spellCheck="false" placeholder="AB-1234"
              className="champ-code" maxLength={7} />
          </label>
          {erreur && <p className="erreur marge" role="alert">{erreur}</p>}
          <button className="bouton jaune plein" disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
        </form>

        <Installer />
        <p className="centre"><Link to="/chef/connexion" className="bouton lien">Espace chef de section</Link></p>
      </div>
    </main>
  )
}
