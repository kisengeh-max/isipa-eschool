// Hors ligne : cache local (IndexedDB) + file d'attente des actions
import { get, set, del } from 'idb-keyval'
import { supabase } from './supabase'

const FILE = 'file-attente'

/** Identifiant stable de l'appareil (sert à limiter les essais de connexion) */
export function idAppareil() {
  let id = null
  try { id = localStorage.getItem('isipa-appareil') } catch { /* stockage indisponible */ }
  if (!id) {
    id = crypto.randomUUID()
    try { localStorage.setItem('isipa-appareil', id) } catch { /* ignoré */ }
  }
  return id
}

export async function lireCache(cle) {
  try { return (await get(cle)) ?? null } catch { return null }
}

export async function ecrireCache(cle, valeur) {
  try { await set(cle, { valeur, enregistre_le: new Date().toISOString() }) } catch { /* ignoré */ }
}

export async function viderCache(cles) {
  for (const c of cles) { try { await del(c) } catch { /* ignoré */ } }
}

/** Ajoute une action à envoyer plus tard ({ table, ligne }) */
export async function mettreEnFile(action) {
  const file = (await lireFile())
  file.push(action)
  try { await set(FILE, file) } catch { /* ignoré */ }
  envoyerFile()
}

async function lireFile() {
  try { return (await get(FILE)) ?? [] } catch { return [] }
}

let envoiEnCours = false

/** Envoie les actions en attente ; garde celles qui échouent pour plus tard */
export async function envoyerFile() {
  if (envoiEnCours || !navigator.onLine) return
  envoiEnCours = true
  try {
    const file = await lireFile()
    const restantes = []
    for (const action of file) {
      const { error } = await supabase.from(action.table)
        .upsert(action.ligne, { onConflict: 'id', ignoreDuplicates: true })
      // erreur réseau : on garde ; refus définitif (droits) : on abandonne l'action
      if (error && (!navigator.onLine || /fetch|network/i.test(error.message))) restantes.push(action)
    }
    await set(FILE, restantes)
  } catch { /* on réessaiera */ } finally {
    envoiEnCours = false
  }
}

export async function demanderStockagePersistant() {
  try { if (navigator.storage?.persist) await navigator.storage.persist() } catch { /* ignoré */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', envoyerFile)
}
