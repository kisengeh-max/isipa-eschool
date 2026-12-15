import { useState } from 'react'
import { supabase } from '../../lib/supabase'

/**
 * Changement du mot de passe du chef de section.
 * obligatoire = true : première connexion avec un mot de passe provisoire.
 */
export default function ChangerMotDePasse({ obligatoire = false, onTermine }) {
  const [mdp, setMdp] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function enregistrer(e) {
    e.preventDefault()
    setErreur(''); setSucces('')
    if (mdp.length < 12) return setErreur('Le mot de passe doit contenir au moins 12 caractères.')
    if (!/[A-Za-z]/.test(mdp) || !/[0-9]/.test(mdp)) return setErreur('Mélangez des lettres et des chiffres.')
    if (mdp !== confirmation) return setErreur('Les deux mots de passe ne sont pas identiques.')

    setEnvoi(true)
    const { error } = await supabase.auth.updateUser({ password: mdp })
    if (error) {
      setEnvoi(false)
      if (/same|different/i.test(error.message)) return setErreur('Choisissez un mot de passe différent du mot de passe provisoire.')
      return setErreur('Changement impossible : ' + error.message)
    }
    await supabase.rpc('chef_mdp_change')
    setEnvoi(false)
    setMdp(''); setConfirmation('')
    setSucces('Mot de passe modifié. Utilisez-le à vos prochaines connexions.')
    if (onTermine) onTermine()
  }

  return (
    <form className="carte pad" onSubmit={enregistrer}>
      <h2 style={{ marginTop: 0 }}>{obligatoire ? 'Choisissez votre mot de passe personnel' : 'Changer mon mot de passe'}</h2>
      {obligatoire && (
        <p className="aide marge">
          Vous vous êtes connecté avec un mot de passe <strong>provisoire</strong>. Choisissez maintenant votre propre
          mot de passe : vous serez la seule personne à le connaître.
        </p>
      )}
      <label>Nouveau mot de passe
        <input type={voir ? 'text' : 'password'} value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="new-password" required />
        <span className="aide">Au moins 12 caractères, lettres et chiffres. Une phrase facile à retenir convient (ex. Isipa2027CoursDuMatin).</span>
      </label>
      <label>Confirmer le mot de passe
        <input type={voir ? 'text' : 'password'} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" required />
      </label>
      <label className="case">
        <input type="checkbox" checked={voir} onChange={(e) => setVoir(e.target.checked)} />
        Afficher le mot de passe
      </label>
      {erreur && <p className="erreur marge" role="alert">{erreur}</p>}
      {succes && <p className="succes marge" role="status">{succes}</p>}
      <button className="bouton jaune plein" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer'}</button>
    </form>
  )
}
