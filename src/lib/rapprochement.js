// Rapprochement des lignes d'un fichier avec les étudiants et filières déjà enregistrés
import { cleNom } from './noms'

// minuscules, sans accents ni espaces, ordre conservé : « L1 IG » -> « l1ig »
const compact = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const mots = (t) => new Set(cleNom(t).split(' ').filter(Boolean))

/** Retrouve une filière à partir d'un texte (« L1 IG », « l1ig », « Fiscalité »…) */
export function trouverFiliere(texte, filieres) {
  const c = compact(texte)
  if (!c) return null
  // ordre des mots ignoré pour les noms ; collé ou espacé indifférent pour les codes
  return filieres.find((f) => compact(f.code) === c || compact(f.nom) === c ||
    cleNom(f.code) === cleNom(texte) || cleNom(f.nom) === cleNom(texte)) || null
}

/** Prépare la recherche d'étudiants par nom */
export function indexer(etudiants) {
  const parCle = new Map()
  for (const e of etudiants) {
    const k = cleNom(e.nom_tel_que_fourni)
    if (!parCle.has(k)) parCle.set(k, [])
    parCle.get(k).push(e)
  }
  return { parCle, liste: etudiants.map((e) => ({ e, mots: mots(e.nom_tel_que_fourni) })) }
}

/**
 * Cherche un étudiant :
 *  - existant : même nom (ordre des mots, accents, majuscules ignorés) et unique
 *  - probable : un des deux noms contient tous les mots de l'autre (ex. sans le postnom), et unique
 *  - ambigu   : plusieurs étudiants correspondent
 *  - nouveau  : aucun
 * restreindreA : liste d'identifiants de filières (pour départager des homonymes)
 */
export function trouverEtudiant(nom, index, restreindreA = null) {
  const filtre = (l) => (restreindreA ? l.filter((e) => restreindreA.includes(e.filiere_id)) : l)
  const exacts = index.parCle.get(cleNom(nom)) || []
  const exactsFiltres = exacts.length > 1 ? filtre(exacts) : exacts
  if (exactsFiltres.length === 1) return { statut: 'existant', etudiant: exactsFiltres[0] }
  if (exacts.length > 1) return { statut: 'ambigu', candidats: exacts }

  const m = mots(nom)
  if (m.size < 2) return { statut: 'nouveau' }
  const inclus = (a, b) => [...a].every((x) => b.has(x))
  let proches = index.liste.filter(({ mots: n }) => n.size >= 2 && (inclus(m, n) || inclus(n, m))).map(({ e }) => e)
  if (proches.length > 1) proches = filtre(proches)
  if (proches.length === 1) return { statut: 'probable', etudiant: proches[0] }
  if (proches.length > 1) return { statut: 'ambigu', candidats: proches }
  return { statut: 'nouveau' }
}
