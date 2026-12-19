// Replays côté étudiant : écoute en ligne (directement depuis Google Drive, sans passer par Supabase)
// et téléchargement pour écouter hors ligne (gardé dans l'application, sur le téléphone).
import { get, set } from 'idb-keyval'
import { demanderStockagePersistant } from './horsligne'

const CACHE = 'isipa-replays'
const CLE_INDEX = 'replays-telecharges'

export const urlDrive = (driveId, cle) =>
  `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveId)}?alt=media&key=${encodeURIComponent(cle || '')}`

const cleCache = (driveId) => new URL(`replay-hors-ligne/${driveId}`, window.location.origin + import.meta.env.BASE_URL).href

export function taille(octets) {
  if (!octets) return ''
  const mo = octets / 1048576
  return mo < 1 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${mo.toFixed(1).replace('.', ',')} Mo`
}

export function duree(secondes) {
  if (!secondes || !isFinite(secondes)) return ''
  const s = Math.round(secondes)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${Math.max(1, m)} min`
}

export function horloge(secondes) {
  if (!isFinite(secondes) || secondes < 0) return '--:--'
  const s = Math.floor(secondes)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

export async function lireIndex() {
  try { return (await get(CLE_INDEX)) ?? {} } catch { return {} }
}

/** Télécharge un replay dans l'application ; onProgres(0..1) */
export async function telecharger(replay, cle, onProgres, signal) {
  const rep = await fetch(urlDrive(replay.drive_id, cle), { signal })
  if (!rep.ok) throw new Error(rep.status === 403 ? 'Google limite temporairement ce fichier. Réessayez plus tard.' : `Téléchargement impossible (code ${rep.status}).`)
  const total = Number(rep.headers.get('content-length')) || replay.taille || 0
  const lecteur = rep.body.getReader()
  const morceaux = []
  let recu = 0
  for (;;) {
    const { done, value } = await lecteur.read()
    if (done) break
    morceaux.push(value)
    recu += value.length
    if (total) onProgres?.(Math.min(1, recu / total))
  }
  const type = rep.headers.get('content-type')?.startsWith('audio') ? rep.headers.get('content-type') : 'audio/webm'
  const blob = new Blob(morceaux, { type })
  await demanderStockagePersistant()
  const cache = await caches.open(CACHE)
  await cache.put(cleCache(replay.drive_id), new Response(blob, { headers: { 'Content-Type': type } }))
  const index = await lireIndex()
  index[replay.drive_id] = {
    drive_id: replay.drive_id, id: replay.id, titre: replay.titre, enseignant: replay.enseignant,
    date_cours: replay.date_cours, partie: replay.partie, nb_parties: replay.nb_parties, duree: replay.duree,
    signets: replay.signets ?? [], taille: blob.size, telecharge_le: new Date().toISOString(),
  }
  await set(CLE_INDEX, index)
  return index
}

export async function supprimerTelechargement(driveId) {
  try { await (await caches.open(CACHE)).delete(cleCache(driveId)) } catch { /* ignoré */ }
  const index = await lireIndex()
  delete index[driveId]
  try { await set(CLE_INDEX, index) } catch { /* ignoré */ }
  return index
}

/** Adresse à donner au lecteur : le fichier du téléphone s'il est téléchargé, sinon Google Drive */
export async function sourceLecture(driveId, cle) {
  try {
    const rep = await (await caches.open(CACHE)).match(cleCache(driveId))
    if (rep) return { url: URL.createObjectURL(await rep.blob()), local: true }
  } catch { /* ignoré */ }
  return { url: urlDrive(driveId, cle), local: false }
}

export async function espaceTelephone() {
  try {
    const e = await navigator.storage?.estimate?.()
    return e ? { utilise: e.usage ?? 0, libre: Math.max(0, (e.quota ?? 0) - (e.usage ?? 0)) } : null
  } catch { return null }
}

// Position d'écoute (reprise là où l'étudiant s'était arrêté)
export const lirePosition = (driveId) => { try { return Number(localStorage.getItem('pos-' + driveId)) || 0 } catch { return 0 } }
export const ecrirePosition = (driveId, s) => { try { localStorage.setItem('pos-' + driveId, String(Math.floor(s))) } catch { /* ignoré */ } }
export const dejaEcoute = (driveId) => lirePosition(driveId) > 0
