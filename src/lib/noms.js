/**
 * Clé de comparaison tolérante d'un nom : majuscules, accents, ponctuation
 * et ordre des mots ignorés. Identique à la version serveur (_shared/outils.ts).
 */
export function cleNom(nom) {
  return String(nom || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ')
}

/** Nettoie un nom importé sans le modifier sur le fond (espaces superflus) */
export function nettoyerNom(nom) {
  return String(nom ?? '').replace(/\s+/g, ' ').trim()
}
