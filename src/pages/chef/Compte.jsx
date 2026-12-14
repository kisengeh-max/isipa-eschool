import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import ChangerMotDePasse from './ChangerMotDePasse'

export default function Compte() {
  const [email, setEmail] = useState('')
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''))
  }, [])

  return (
    <>
      <h1>Mon compte</h1>
      <div className="carte">
        <p className="aide">Connecté en tant que</p>
        <p><strong>{email}</strong></p>
        <p className="aide">
          Gardez votre mot de passe pour vous seul. Sur un appareil partagé (PC de la salle, cybercafé),
          appuyez toujours sur « Déconnexion » en partant.
        </p>
      </div>
      <ChangerMotDePasse />
    </>
  )
}
