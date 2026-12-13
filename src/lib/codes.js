// Codes d'accès : 2 lettres + 4 chiffres (I et O exclus)
export const FORMAT_CODE = /^[A-HJ-NP-Z]{2}[0-9]{4}$/

/** "ab 12-34" -> "AB1234" */
export function normaliserCode(saisie) {
  return String(saisie || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Mise en forme pendant la saisie : "ab12" -> "AB-12" */
export function formaterSaisieCode(saisie) {
  const c = normaliserCode(saisie).slice(0, 6)
  return c.length > 2 ? `${c.slice(0, 2)}-${c.slice(2)}` : c
}

export function codeValide(saisie) {
  return FORMAT_CODE.test(normaliserCode(saisie))
}
