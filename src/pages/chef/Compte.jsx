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
          Validation en 2 étapes active. En cas de changement de téléphone, réinstallez Google Authenticator
          avec le même compte Google pour retrouver le code ISIPA.
        </p>
      </div>
      <ChangerMotDePasse />
    </>
  )
}
