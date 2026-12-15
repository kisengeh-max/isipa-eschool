// Promotions : chiffres romains et couleurs propres (dans la palette de l'application)
export const PALETTE = ['#0047d8', '#d99a00', '#16a064', '#7a3fd1', '#d9480f', '#0b8a9b', '#c2255c']

export function romain(n) {
  const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
  let r = ''
  for (const [v, s] of t) while (n >= v) { r += s; n -= v }
  return r
}

/** Couleur d'une promotion (choisie par le chef, sinon selon son rang) */
export function couleurPromo(promo, promos = []) {
  if (promo?.couleur) return promo.couleur
  const rang = Math.max(0, promos.findIndex((p) => p.id === promo?.id))
  return PALETTE[rang % PALETTE.length]
}

/** Variables CSS d'une promotion, à poser dans style={…} */
export function stylePromo(promo, promos) {
  const c = couleurPromo(promo, promos)
  return { '--promo': c, '--promo-leger': c + '1a', '--promo-moyen': c + '40' }
}
