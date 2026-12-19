// Notifications sur le téléphone (gratuites : Web Push).
// Android : Chrome. iPhone : seulement si l'application est ajoutée à l'écran d'accueil (iOS 16.4 et plus).
import { supabase, appelerFonction } from './supabase'

export const notificationsPossibles = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const permission = () => (notificationsPossibles() ? Notification.permission : 'unsupported')

function versOctets(b64) {
  const b = b64.replace(/-/g, '+').replace(/_/g, '/')
  const brut = atob(b + '='.repeat((4 - (b.length % 4)) % 4))
  return Uint8Array.from(brut, (c) => c.charCodeAt(0))
}

async function abonner(demander) {
  if (!notificationsPossibles()) return { erreur: "Ce navigateur ne permet pas les notifications." }
  let p = Notification.permission
  if (p === 'default' && demander) p = await Notification.requestPermission()
  if (p !== 'granted') return { erreur: p === 'denied' ? 'Notifications bloquées : autorisez-les dans les réglages du navigateur pour ce site.' : 'Notifications non autorisées.' }
  const enr = await navigator.serviceWorker.ready
  const { data, erreur } = await appelerFonction('gerer-etudiant', { action: 'push_cle' })
  if (erreur || !data?.cle) return { erreur: erreur || 'Clé de notification indisponible.' }
  const cle = versOctets(data.cle)
  let abo = await enr.pushManager.getSubscription()
  // abonnement fait avec une autre clé : on le remplace
  if (abo) {
    const actuelle = abo.options?.applicationServerKey ? new Uint8Array(abo.options.applicationServerKey) : null
    if (actuelle && (actuelle.length !== cle.length || actuelle.some((o, i) => o !== cle[i]))) { await abo.unsubscribe(); abo = null }
  }
  if (!abo) abo = await enr.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle })
  const j = abo.toJSON()
  const { error } = await supabase.rpc('enregistrer_abonnement', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth })
  if (error) return { erreur: 'Enregistrement de cet appareil impossible. Réessayez.' }
  return { ok: true }
}

/** Demande l'autorisation (à appeler depuis un clic) */
export const activerNotifications = () => abonner(true).catch(() => ({ erreur: 'Activation impossible sur cet appareil.' }))

/** Au démarrage : si déjà autorisé, s'assure que l'appareil est bien enregistré (sans rien demander) */
export async function verifierNotifications() {
  if (!navigator.onLine || permission() !== 'granted') return
  try { await abonner(false) } catch { /* ignoré */ }
}

/** À la déconnexion : cet appareil ne reçoit plus les notifications */
export async function desactiverNotifications() {
  if (!notificationsPossibles()) return
  try {
    const enr = await navigator.serviceWorker.getRegistration()
    const abo = await enr?.pushManager.getSubscription()
    if (!abo) return
    try { await supabase.rpc('retirer_abonnement', { p_endpoint: abo.endpoint }) } catch { /* hors ligne */ }
    await abo.unsubscribe()
  } catch { /* ignoré */ }
}
