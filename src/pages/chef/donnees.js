// Chargements communs aux pages du chef de section
import { supabase } from '../../lib/supabase'

export async function chargerPromotions() {
  const { data, error } = await supabase.from('promotions').select('*').order('ordre')
  if (error) throw error
  return data
}

/** Tous les étudiants (pagination : Supabase renvoie 1000 lignes maximum par requête) */
export async function chargerEtudiants() {
  const tous = []
  for (let debut = 0; ; debut += 1000) {
    const { data, error } = await supabase.from('etudiants')
      .select('id, promotion_id, filiere_id, nom_tel_que_fourni, email, whatsapp, actif, derniere_connexion, cree_le, bloque_jusqu, motif_blocage, code_envoye_le, code_envoye_par')
      .order('nom_tel_que_fourni')
      .range(debut, debut + 999)
    if (error) throw error
    tous.push(...data)
    if (data.length < 1000) break
  }
  return tous
}

/** Filières (listes) de toutes les promotions */
export async function chargerFilieres() {
  const { data, error } = await supabase.from('filieres').select('*').order('promotion_id').order('ordre').order('id')
  if (error) throw error
  return data
}
