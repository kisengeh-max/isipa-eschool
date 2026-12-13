// Outils de dates (heure locale de l'appareil)
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre']

const deux = (n) => String(n).padStart(2, '0')

/** Date -> "2026-12-14" (heure locale) */
export function dateISO(d = new Date()) {
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}

/** "2026-12-14" -> Date locale à minuit */
export function versDate(iso) {
  const [a, m, j] = iso.split('-').map(Number)
  return new Date(a, m - 1, j)
}

export function ajouterJours(iso, n) {
  const d = versDate(iso)
  d.setDate(d.getDate() + n)
  return dateISO(d)
}

/** Lundi de la semaine contenant la date */
export function lundiDe(iso) {
  const d = versDate(iso)
  const decalage = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - decalage)
  return dateISO(d)
}

/** "2026-12-14" -> "lundi 14 décembre" */
export function dateLongue(iso) {
  const d = versDate(iso)
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`
}

/** "08:30:00" -> "08:30" */
export function heureCourte(h) {
  return String(h || '').slice(0, 5)
}

/** Date + heure "HH:MM[:SS]" -> Date locale */
export function moment(iso, heure) {
  const d = versDate(iso)
  const [h, m] = heure.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d
}

/** Date complète lisible : "14/12/2026 à 08:30" */
export function dateHeure(valeur) {
  if (!valeur) return '—'
  const d = new Date(valeur)
  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()} à ${deux(d.getHours())}:${deux(d.getMinutes())}`
}
