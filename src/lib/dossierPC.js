// Dossier « E-SCHOOL » sur le disque de l'ordinateur de la salle (Google Chrome sur ordinateur).
// Le chef choisit le dossier UNE fois ; Chrome s'en souvient (permission redemandée d'un clic si besoin).
import { get, set, del } from 'idb-keyval'

const CLE = 'dossier-eschool'
export const NOM_DOSSIER = 'E-SCHOOL'

/** Écriture directe sur le disque possible ? (Chrome / Edge sur ordinateur) */
export const dossierPossible = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window

export async function dossierMemorise() {
  try { return (await get(CLE)) ?? null } catch { return null }
}

export async function oublierDossier() {
  try { await del(CLE) } catch { /* ignoré */ }
}

/** Ouvre la fenêtre de choix ; crée « E-SCHOOL » dans le dossier choisi s'il ne s'appelle pas déjà ainsi */
export async function choisirDossier() {
  let choisi = await window.showDirectoryPicker({ id: 'eschool', mode: 'readwrite', startIn: 'documents' })
  if (choisi.name !== NOM_DOSSIER) choisi = await choisi.getDirectoryHandle(NOM_DOSSIER, { create: true })
  await set(CLE, choisi)
  return choisi
}

/** 'granted' | 'prompt' | 'denied'. Avec demander = true, Chrome affiche sa question (il faut un clic). */
export async function autorisation(dossier, demander = false) {
  if (!dossier) return 'denied'
  try {
    let etat = await dossier.queryPermission({ mode: 'readwrite' })
    if (etat === 'prompt' && demander) etat = await dossier.requestPermission({ mode: 'readwrite' })
    return etat
  } catch {
    return 'denied'
  }
}

/** Ajoute un morceau à la fin d'un fichier (le crée au besoin) */
export async function ajouterAuFichier(dossier, nom, blob) {
  const fh = await dossier.getFileHandle(nom, { create: true })
  const actuel = await fh.getFile()
  const w = await fh.createWritable({ keepExistingData: true })
  await w.seek(actuel.size)
  await w.write(blob)
  await w.close()
  return actuel.size + blob.size
}

export async function remplacerFichier(dossier, nom, blob) {
  const fh = await dossier.getFileHandle(nom, { create: true })
  const w = await fh.createWritable({ keepExistingData: false })
  await w.write(blob)
  await w.close()
}

export async function lireFichier(dossier, nom) {
  const fh = await dossier.getFileHandle(nom)
  return fh.getFile()
}

export async function supprimerFichier(dossier, nom) {
  await dossier.removeEntry(nom)
}

/** Fichiers audio du dossier, du plus récent au plus ancien */
export async function listerFichiers(dossier) {
  const liste = []
  for await (const [nom, h] of dossier.entries()) {
    if (h.kind !== 'file' || !/\.(webm|ogg|opus|m4a|mp3)$/i.test(nom)) continue
    try {
      const f = await h.getFile()
      liste.push({ nom, taille: f.size, modifie: f.lastModified })
    } catch { /* fichier en cours d'écriture */ }
  }
  return liste.sort((a, b) => b.modifie - a.modifie)
}

// ---------------------------------------------------------------- Secours (autres navigateurs)
// Sans accès au disque, les morceaux sont gardés dans l'application puis téléchargés à la fin de chaque partie.
const cleSecours = (nom) => `secours-${nom}`

export async function secoursAjouter(nom, blob) {
  const actuel = (await get(cleSecours(nom))) ?? []
  actuel.push(blob)
  await set(cleSecours(nom), actuel)
}

export async function secoursLire(nom) {
  const morceaux = (await get(cleSecours(nom))) ?? []
  return new Blob(morceaux, { type: 'audio/webm' })
}

export async function secoursEffacer(nom) {
  try { await del(cleSecours(nom)) } catch { /* ignoré */ }
}

export function telechargerBlob(blob, nom) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nom
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
