// Lecture d'une liste d'étudiants en PDF (V1.6)
// Fonctionne avec un PDF créé par un ordinateur (Word, Excel…). Un PDF scanné (photo) ne contient pas de texte.
import { trouverFiliere } from './rapprochement'

const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
// +243 8x xxx xxxx, 08x xxx xxxx, 243…, 8x xxx xxxx (espaces, points ou tirets acceptés)
const RE_TEL = /(?:\+|00)?(?:243[\s.-]?)?0?[89]\d(?:[\s.-]?\d){7}/g
const ENTETES = ['nom', 'noms', 'postnom', 'prenom', 'telephone', 'tel', 'email', 'mail', 'whatsapp', 'numero', 'sexe', 'n°', 'no', 'contact', 'signature', 'observation']
const BRUIT = ['liste', 'annee', 'academique', 'institut', 'isipa', 'idiofa', 'page', 'republique', 'ministere', 'enseignement', 'superieur', 'total', 'effectif', 'date', 'fait a', 'secretaire', 'chef de section']

const simplifier = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const compact = (t) => simplifier(t).replace(/[^a-z0-9]/g, '')

/** Filière citée dans une ligne-titre (« LISTE DES ÉTUDIANTS L1 IG », « PROMOTION : L2 TMR ») */
function filiereDansTitre(texte, filieres) {
  const exacte = trouverFiliere(texte, filieres)
  if (exacte) return exacte
  const c = compact(texte)
  // la plus longue correspondance l'emporte (« L1 CPTE » plutôt que « L1 C… »)
  return [...filieres]
    .sort((a, b) => compact(b.code).length - compact(a.code).length)
    .find((f) => [f.code, f.nom].some((x) => compact(x).length >= 3 && c.includes(compact(x)))) || null
}

/** Regroupe les morceaux de texte d'une page en lignes (même hauteur), de gauche à droite */
function lignesDePage(items) {
  const lignes = []
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue
    const x = it.transform[4], y = it.transform[5]
    let l = lignes.find((li) => Math.abs(li.y - y) <= 3)
    if (!l) { l = { y, morceaux: [] }; lignes.push(l) }
    l.morceaux.push({ x, fin: x + (it.width || 0), texte: it.str })
  }
  lignes.sort((a, b) => b.y - a.y)
  return lignes.map((l) => {
    l.morceaux.sort((a, b) => a.x - b.x)
    let texte = ''
    let fin = null
    for (const m of l.morceaux) {
      if (fin !== null && m.x - fin > 1) texte += ' '
      texte += m.texte
      fin = m.fin
    }
    return texte.replace(/\s+/g, ' ').trim()
  })
}

/** Transforme une ligne de texte en { nom, email, whatsapp } (ou null si ce n'est pas un étudiant) */
export function analyserLigne(texte) {
  const emails = texte.match(RE_EMAIL) || []
  let reste = texte.replace(RE_EMAIL, ' ')
  const tels = reste.match(RE_TEL) || []
  reste = reste.replace(RE_TEL, ' ')
  const s = simplifier(reste)
  const motsCles = ENTETES.filter((m) => new RegExp(`(^|[^a-z])${m.replace('°', '°?')}([^a-z]|$)`).test(s)).length
  if (!emails.length && !tels.length && motsCles >= 2) return null // ligne d'en-tête du tableau
  const mots = reste
    .replace(/^\s*\d{1,4}\s*[.)°-]?\s+/, '') // numéro d'ordre
    .split(/\s+/)
    .filter((m) => m && !/\d/.test(m)) // matricules, dates…
    .filter((m) => !/^(m|f|masculin|feminin|féminin|h)$/i.test(m)) // colonne sexe
    .filter((m) => /[A-Za-zÀ-ÿ]/.test(m))
    .map((m) => m.replace(/^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ'-]+$/g, ''))
    .filter(Boolean)
  if (mots.length < 2 || mots.length > 7) return null
  if (!emails.length && !tels.length && BRUIT.some((b) => s.includes(b))) return null
  return { nom: mots.join(' '), email: emails[0] || '', whatsapp: (tels[0] || '').replace(/[\s.-]/g, '') }
}

/**
 * Lit un PDF et renvoie une « feuille » au même format qu'un fichier Excel :
 * titres [Nom, Email, WhatsApp], lignes-titres de filière (une seule case), puis les étudiants.
 */
export async function lirePdf(donnees, filieres, pdfjs, nomFichier = 'PDF') {
  const doc = await pdfjs.getDocument({ data: donnees, isEvalSupported: false }).promise
  const lignes = [['Nom', 'Email', 'WhatsApp']]
  let caracteres = 0
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const contenu = await page.getTextContent()
    for (const texte of lignesDePage(contenu.items)) {
      caracteres += texte.length
      const aContact = RE_EMAIL.test(texte) || new RegExp(RE_TEL.source).test(texte)
      RE_EMAIL.lastIndex = 0
      if (!aContact) {
        const f = filiereDansTitre(texte, filieres)
        if (f && texte.split(/\s+/).length <= 10) { lignes.push([f.code, '', '']); continue }
      }
      const etu = analyserLigne(texte)
      if (etu) lignes.push([etu.nom, etu.email, etu.whatsapp])
    }
  }
  if (caracteres < 30) {
    throw new Error("Ce PDF ne contient pas de texte lisible (document scanné ou photo). Demandez le fichier d'origine (Word ou Excel), ou un PDF créé par ordinateur.")
  }
  return { nom: nomFichier, lignes }
}
