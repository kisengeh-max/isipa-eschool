// Inscrit la durée dans un fichier audio WebM produit par le navigateur.
// Sans cette durée, les lecteurs affichent « --:-- » et ne permettent pas d'avancer dans le cours.
// (Le navigateur ne connaît pas la durée au début de l'enregistrement : on la corrige à la fin.)

const ID_EBML = 0x1a45dfa3
const ID_SEGMENT = 0x18538067
const ID_INFO = 0x1549a966
const ID_ECHELLE = 0x2ad7b1   // TimecodeScale
const ID_DUREE = 0x4489       // Duration
const ID_CLUSTER = 0x1f43b675

function lireId(o, pos) {
  const b = o[pos]
  let long = 1
  while (long <= 4 && !(b & (0x80 >> (long - 1)))) long++
  if (long > 4 || pos + long > o.length) return null
  let v = 0
  for (let i = 0; i < long; i++) v = v * 256 + o[pos + i]
  return { valeur: v, long }
}

function lireTaille(o, pos) {
  const b = o[pos]
  let long = 1
  while (long <= 8 && !(b & (0x80 >> (long - 1)))) long++
  if (long > 8 || pos + long > o.length) return null
  let v = b & (0xff >> long)
  let inconnue = v === (0xff >> long)
  for (let i = 1; i < long; i++) {
    v = v * 256 + o[pos + i]
    if (o[pos + i] !== 0xff) inconnue = false
  }
  return { valeur: v, long, inconnue }
}

function ecrireTaille(valeur, long) {
  const r = new Uint8Array(long)
  let v = valeur
  for (let i = long - 1; i >= 0; i--) { r[i] = v % 256; v = Math.floor(v / 256) }
  r[0] |= 0x80 >> (long - 1)
  return r
}

const tient = (valeur, long) => valeur < 2 ** (7 * long) - 1

/**
 * Renvoie un nouveau Blob avec la durée inscrite (ou le Blob d'origine si impossible).
 * @param {Blob} fichier  @param {number} dureeMs
 */
export async function inscrireDuree(fichier, dureeMs) {
  try {
    const tete = new Uint8Array(await fichier.slice(0, Math.min(fichier.size, 256 * 1024)).arrayBuffer())
    let pos = 0
    const ebml = lireId(tete, pos)
    if (!ebml || ebml.valeur !== ID_EBML) return fichier
    pos += ebml.long
    const tEbml = lireTaille(tete, pos)
    pos += tEbml.long + tEbml.valeur

    const seg = lireId(tete, pos)
    if (!seg || seg.valeur !== ID_SEGMENT) return fichier
    const posTailleSeg = pos + seg.long
    const tSeg = lireTaille(tete, posTailleSeg)
    pos = posTailleSeg + tSeg.long

    // Recherche du bloc « Info » parmi les premiers éléments du segment
    while (pos < tete.length) {
      const id = lireId(tete, pos)
      if (!id || id.valeur === ID_CLUSTER) return fichier
      const t = lireTaille(tete, pos + id.long)
      if (!t || t.inconnue) return fichier
      const debutDonnees = pos + id.long + t.long
      if (id.valeur !== ID_INFO) { pos = debutDonnees + t.valeur; continue }

      const finInfo = debutDonnees + t.valeur
      if (finInfo > tete.length) return fichier
      let echelle = 1000000
      let duree = null
      for (let p = debutDonnees; p < finInfo;) {
        const cid = lireId(tete, p)
        const ct = lireTaille(tete, p + cid.long)
        const d = p + cid.long + ct.long
        if (cid.valeur === ID_ECHELLE) { let v = 0; for (let i = 0; i < ct.valeur; i++) v = v * 256 + tete[d + i]; echelle = v || echelle }
        if (cid.valeur === ID_DUREE) duree = { pos: d, long: ct.valeur }
        p = d + ct.valeur
      }
      const valeur = (dureeMs * 1000000) / echelle

      // Durée déjà présente : on remplace simplement la valeur
      if (duree) {
        const copie = tete.slice()
        const vue = new DataView(copie.buffer)
        if (duree.long === 8) vue.setFloat64(duree.pos, valeur)
        else if (duree.long === 4) vue.setFloat32(duree.pos, valeur)
        else return fichier
        return new Blob([copie, fichier.slice(tete.length)], { type: fichier.type || 'audio/webm' })
      }

      // Sinon on ajoute l'élément Duration (11 octets) à la fin du bloc Info
      const element = new Uint8Array(11)
      element[0] = 0x44; element[1] = 0x89; element[2] = 0x88
      new DataView(element.buffer).setFloat64(3, valeur)
      const nouvelleTailleInfo = t.valeur + element.length
      const longInfo = tient(nouvelleTailleInfo, t.long) ? t.long : 8
      const tailleInfo = ecrireTaille(nouvelleTailleInfo, longInfo)
      const ecart = element.length + (longInfo - t.long)

      let tailleSegment = tete.slice(posTailleSeg, posTailleSeg + tSeg.long)   // taille inconnue : inchangée
      if (!tSeg.inconnue) {
        const nv = tSeg.valeur + ecart
        if (!tient(nv, tSeg.long)) return fichier
        tailleSegment = ecrireTaille(nv, tSeg.long)
      }
      const morceaux = [
        tete.slice(0, posTailleSeg), tailleSegment,
        tete.slice(posTailleSeg + tSeg.long, pos + id.long), tailleInfo,
        tete.slice(debutDonnees, finInfo), element,
        tete.slice(finInfo), fichier.slice(tete.length),
      ]
      return new Blob(morceaux, { type: fichier.type || 'audio/webm' })
    }
    return fichier
  } catch {
    return fichier
  }
}
