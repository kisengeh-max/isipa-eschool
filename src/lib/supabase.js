import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const cle = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configurationManquante = !url || !cle

export const supabase = createClient(url || 'https://configuration-manquante.supabase.co', cle || 'manquante', {
  db: { schema: 'isipa' },  // toutes les données ISIPA sont dans le schéma « isipa »
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'isipa-auth' }
})

/** Appelle une fonction serveur et renvoie { data } ou { erreur: "message lisible" } */
export async function appelerFonction(nom, corps) {
  if (!navigator.onLine) return { erreur: 'Pas de connexion Internet. Réessayez quand le réseau revient.' }
  try {
    const { data, error } = await supabase.functions.invoke(nom, { body: corps })
    if (error) {
      let message = 'Erreur du serveur. Réessayez.'
      try {
        const detail = await error.context?.json?.()
        if (detail?.erreur) message = detail.erreur
      } catch { /* réponse non lisible */ }
      if (error.name === 'FunctionsFetchError') message = 'Connexion au serveur impossible. Vérifiez le réseau.'
      return { erreur: message }
    }
    return { data }
  } catch {
    return { erreur: 'Connexion au serveur impossible. Vérifiez le réseau.' }
  }
}

/** true si l'erreur vient d'un problème de réseau (et non d'un refus) */
export function estErreurReseau(error) {
  if (!navigator.onLine) return true
  const m = String(error?.message || error || '')
  return /fetch|network|réseau|Failed|timeout/i.test(m)
}
