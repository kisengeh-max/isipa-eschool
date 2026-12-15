// Jours fériés (RDC, Ordonnance n° 23/042 du 30 mars 2023) + jours ajoutés par le chef de section
import { supabase } from './supabase'

export async function chargerFeries() {
  const { data, error } = await supabase.from('jours_feries').select('id, date, nom, annuel').order('date')
  if (error) throw error
  return data
}

/** Jour férié d'une date « AAAA-MM-JJ » (ou null) */
export function ferieDuJour(iso, feries) {
  if (!feries?.length) return null
  return feries.find((f) => (f.annuel ? f.date.slice(5) === iso.slice(5) : f.date === iso)) || null
}

export function estDimanche(iso) {
  const [a, m, j] = iso.split('-').map(Number)
  return new Date(a, m - 1, j).getDay() === 0
}
