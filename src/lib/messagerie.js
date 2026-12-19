// Messagerie interne (V3) : messages privés chef <-> étudiant, annonces (promotion / tous).
// Envoi possible hors ligne : le message attend sur l'appareil (petite horloge) puis part tout seul.
import { get, set } from 'idb-keyval'
import { supabase, appelerFonction, estErreurReseau } from './supabase'

const CLE_ATTENTE = 'messages-en-attente'
const CHAMPS = 'id, cible, etudiant_id, promotion_id, de_etudiant, contenu, envoye_le, distribue_le, lu_le'

const ecouteurs = new Set()
export function ecouterFile(fn) { ecouteurs.add(fn); return () => ecouteurs.delete(fn) }
const prevenir = () => ecouteurs.forEach((f) => { try { f() } catch { /* ignoré */ } })

export async function messagesEnAttente() {
  try { return (await get(CLE_ATTENTE)) ?? [] } catch { return [] }
}

/** Ajoute un message à la file d'envoi et tente de l'envoyer tout de suite */
export async function envoyerMessage({ cible, etudiant_id = null, promotion_id = null, de_etudiant = false, contenu }) {
  const texte = (contenu || '').trim().slice(0, 4000)
  if (!texte) return null
  const m = { id: crypto.randomUUID(), cible, etudiant_id, promotion_id, de_etudiant, contenu: texte, envoye_le: new Date().toISOString() }
  const file = await messagesEnAttente()
  file.push(m)
  try { await set(CLE_ATTENTE, file) } catch { /* ignoré */ }
  prevenir()
  envoyerEnAttente()
  return m
}

let envoiEnCours = false
export async function envoyerEnAttente() {
  if (envoiEnCours || !navigator.onLine) return
  envoiEnCours = true
  try {
    const { data: sess } = await supabase.auth.getSession()
    if (!sess.session) return
    const file = await messagesEnAttente()
    if (!file.length) return
    const restants = []
    for (const m of file) {
      const { error } = await supabase.from('messages').insert(m)
      if (!error) { appelerFonction('gerer-etudiant', { action: 'notifier', message_id: m.id }); continue }
      if (error.code === '23505') continue                 // déjà arrivé (envoi précédent interrompu)
      if (estErreurReseau(error)) restants.push(m)         // pas de réseau : on réessaiera
      // autre refus (compte désactivé…) : le message est abandonné
    }
    // garder aussi ceux ajoutés pendant l'envoi
    const maintenant = await messagesEnAttente()
    const traites = new Set(file.map((m) => m.id))
    await set(CLE_ATTENTE, [...restants, ...maintenant.filter((m) => !traites.has(m.id))])
  } catch { /* on réessaiera */ } finally {
    envoiEnCours = false
    prevenir()
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', envoyerEnAttente)
  setInterval(() => { if (document.visibilityState === 'visible') envoyerEnAttente() }, 30_000)
}

/** Coches façon WhatsApp : attente (horloge) · envoye (1 coche) · distribue (2 coches grises) · lu (2 coches bleues) */
export function statut(m) {
  if (m.attente) return 'attente'
  if (m.lu_le) return 'lu'
  if (m.distribue_le) return 'distribue'
  return 'envoye'
}

/** Accusé de réception (lu = false) ou de lecture (lu = true) */
export async function marquer(ids, lu) {
  if (!ids?.length || !navigator.onLine) return
  try { await supabase.rpc('marquer_messages', { ids, lu }) } catch { /* ignoré */ }
}

// ---------------------------------------------------------------- Étudiant
export async function chargerMessagesEtudiant() {
  const [{ data, error }, { data: lus }] = await Promise.all([
    supabase.from('messages').select(CHAMPS).order('envoye_le', { ascending: false }).limit(400),
    supabase.from('messages_lus').select('message_id').limit(2000),
  ])
  if (error) throw error
  return { messages: (data ?? []).reverse(), lus: (lus ?? []).map((l) => l.message_id) }
}

// ---------------------------------------------------------------- Chef de section
export async function chargerConversations() {
  const { data, error } = await supabase.rpc('conversations_chef')
  if (error) throw error
  return data ?? []
}

export async function chargerConversation(etudiantId) {
  const { data, error } = await supabase.from('messages').select(CHAMPS)
    .eq('cible', 'etudiant').eq('etudiant_id', etudiantId)
    .order('envoye_le', { ascending: false }).limit(500)
  if (error) throw error
  return (data ?? []).reverse()
}

export async function chargerAnnonces() {
  const { data, error } = await supabase.from('messages').select(CHAMPS)
    .in('cible', ['promotion', 'tous']).order('envoye_le', { ascending: false }).limit(300)
  if (error) throw error
  const liste = (data ?? []).reverse()
  let lectures = {}
  if (liste.length) {
    const { data: l } = await supabase.rpc('lectures_annonces', { ids: liste.map((m) => m.id) })
    lectures = l ?? {}
  }
  return { annonces: liste, lectures }
}

export async function nombreNonLusChef() {
  const { count } = await supabase.from('messages').select('id', { count: 'exact', head: true })
    .eq('de_etudiant', true).is('lu_le', null)
  return count ?? 0
}

/** Messages des étudiants arrivés sur l'appareil du chef (2 coches grises chez l'étudiant) */
export async function accuserReceptionChef() {
  const { data } = await supabase.from('messages').select('id').eq('de_etudiant', true).is('distribue_le', null).limit(500)
  if (data?.length) await marquer(data.map((m) => m.id), false)
}

export async function supprimerMessage(id) {
  const { error } = await supabase.from('messages').delete().eq('id', id)
  return !error
}

// ---------------------------------------------------------------- Temps réel
/** Appelle fn à chaque nouveau message, accusé de lecture ou suppression. Renvoie la fonction d'arrêt. */
export function ecouterTempsReel(fn) {
  const canal = supabase.channel('isipa-messages-' + Math.random().toString(36).slice(2))
    .on('postgres_changes', { event: '*', schema: 'isipa', table: 'messages' }, (p) => fn(p))
    .on('postgres_changes', { event: 'INSERT', schema: 'isipa', table: 'messages_lus' }, (p) => fn(p))
    .subscribe()
  return () => { try { supabase.removeChannel(canal) } catch { /* ignoré */ } }
}
