import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import ChangerMotDePasse from './ChangerMotDePasse'
import BoutonTheme from '../../composants/BoutonTheme'

export default function Compte() {
  const [email, setEmail] = useState('')
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''))
  }, [])

  return (
    <>
      <div className="titre-vue"><div><h1>Mon compte</h1><p className="sous">Mot de passe et apparence</p></div></div>
      <div className="carte pad marge">
        <p className="aide">Connecté en tant que</p>
        <p><strong>{email}</strong></p>
        <p className="aide">
          Gardez votre mot de passe pour vous seul. Sur un appareil partagé (PC de la salle, cybercafé),
          appuyez toujours sur « Déconnexion » en partant.
        </p>
        <div style={{ marginTop: 12 }}><BoutonTheme avecTexte className="bouton" /></div>
      </div>
      <ChangerMotDePasse />
    </>
  )
}
