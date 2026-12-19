// Enregistrement des cours depuis l'ordinateur de la salle (Google Chrome).
//  • Son : micro de la salle + son de l'onglet Meet, mélangés en mono, Opus 16 kbps (~7 Mo par heure)
//  • Sauvegarde sur le disque (dossier E-SCHOOL) toutes les minutes : une coupure fait perdre 1 minute au plus
//  • Un nouveau fichier toutes les heures ; la durée est inscrite dans chaque fichier terminé
//  • Signets (« Marquer ce moment »), reprise après coupure, écran maintenu allumé
// L'enregistrement continue quand le chef change de page dans l'application (module unique).
import { get, set, del } from 'idb-keyval'
import { mettreEnFile } from './horsligne'
import { inscrireDuree } from './webmDuree'
import { romain } from './promotions'
import * as D from './dossierPC'

const CLE_ETAT = 'enregistrement-en-cours'
export const DUREE_PARTIE_S = 60 * 60       // un fichier par heure
const TRANCHE_MS = 60 * 1000                // écriture sur le disque chaque minute
const SILENCE_S = 120                       // alerte après 2 minutes sans son
const SEUIL_SILENCE = 0.02
export const DEBIT = 16000

const ETAT_INITIAL = {
  statut: 'arret',            // arret | preparation | enregistre | finalisation
  erreur: '', erreurEcriture: '',
  titre: '', promotion: null, partie: 0, debut: null,
  secondesPartie: 0, secondesTotal: 0, octetsPartie: 0, derniereSauvegarde: null,
  niveaux: { micro: null, meet: null }, silence: false, meetPerdu: false,
  signets: [], parties: [], surDisque: true,
}

let etat = { ...ETAT_INITIAL }
const ecouteurs = new Set()
function maj(partiel) {
  etat = { ...etat, ...partiel }
  for (const f of ecouteurs) { try { f(etat) } catch { /* ignoré */ } }
}
export function abonner(fn) { ecouteurs.add(fn); fn(etat); return () => ecouteurs.delete(fn) }
export const lireEtat = () => etat
export const enCours = () => etat.statut === 'enregistre' || etat.statut === 'finalisation' || etat.statut === 'preparation'

// ---------------------------------------------------------------- Interne
let flux = { micro: null, meet: null }
let noeuds = { micro: null, meet: null }
let ctx = null, compresseur = null, destination = null
let recorder = null, partie = null, infos = null
let fileEcriture = Promise.resolve()
let minuteur = 0, verrou = null, rotation = false, silenceDepuis = null, debutPerf = 0
let titreOrigine = ''

export function formatTemps(s) {
  const t = Math.max(0, Math.floor(s))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

function typeAudio() {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
  return types.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || ''
}

export function enregistrementPossible() {
  return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && typeAudio())
}
export const sonMeetPossible = () => !!navigator.mediaDevices?.getDisplayMedia

function court(texte) {
  return (texte || 'Cours').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'Cours'
}

function nomFichier(n) {
  const d = new Date(infos.debut)
  const deux = (x) => String(x).padStart(2, '0')
  const jour = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
  const heure = `${deux(d.getHours())}h${deux(d.getMinutes())}`
  return `Promo-${romain(infos.promotion.id)}_${jour}_${heure}_${court(infos.titre)}_p${n}_${infos.id.slice(0, 8)}.webm`
}

function messageErreur(e) {
  const m = String(e?.message || e || '')
  if (m === 'SANS_SON_MEET') return "Le son de Meet n'a pas été partagé. Recommencez : choisissez l'onglet du cours Meet ET cochez « Partager aussi l'audio de l'onglet »."
  if (m === 'AUCUNE_SOURCE') return 'Choisissez au moins une source de son (micro ou Meet).'
  if (m === 'DOSSIER') return "Le dossier E-SCHOOL n'est plus autorisé. Cliquez sur « Choisir le dossier E-SCHOOL »."
  if (e?.name === 'NotAllowedError') return 'Partage ou micro refusé. Recommencez et autorisez Chrome (micro + partage de l\'onglet Meet).'
  if (e?.name === 'NotFoundError') return 'Aucun micro trouvé sur cet ordinateur. Branchez un micro ou décochez « Micro de la salle ».'
  if (e?.name === 'NotReadableError') return 'Le micro est déjà utilisé par un autre programme. Fermez-le puis réessayez.'
  return "Démarrage impossible : " + (m || 'erreur inconnue')
}

function niveau(analyseur) {
  if (!analyseur) return null
  const t = new Float32Array(analyseur.fftSize)
  analyseur.getFloatTimeDomainData(t)
  let s = 0
  for (let i = 0; i < t.length; i++) s += t[i] * t[i]
  return Math.min(1, Math.sqrt(Math.sqrt(s / t.length)) * 2.2)   // échelle « ressentie »
}

function brancher(nom) {
  const s = flux[nom]
  if (!s || !ctx) return
  const source = ctx.createMediaStreamSource(s)
  const gain = ctx.createGain()
  gain.gain.value = 1
  const analyseur = ctx.createAnalyser()
  analyseur.fftSize = 1024
  source.connect(gain)
  gain.connect(compresseur)
  gain.connect(analyseur)
  noeuds[nom] = { source, gain, analyseur }
}

function debrancher(nom) {
  const n = noeuds[nom]
  if (n) { try { n.source.disconnect(); n.gain.disconnect() } catch { /* ignoré */ } }
  noeuds[nom] = null
  flux[nom]?.getTracks().forEach((t) => t.stop())
  flux[nom] = null
}

async function capturerMeet() {
  const s = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 1, width: { max: 320 }, height: { max: 240 } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
    preferCurrentTab: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: 'include',
  })
  if (!s.getAudioTracks().length) { s.getTracks().forEach((t) => t.stop()); throw new Error('SANS_SON_MEET') }
  // on garde l'image (sinon Chrome peut couper le partage) mais on ne l'utilise pas
  s.getVideoTracks().forEach((t) => { t.enabled = false })
  s.getAudioTracks()[0].addEventListener('ended', () => {
    if (etat.statut !== 'enregistre') return
    debrancher('meet')
    maj({ meetPerdu: true })
  })
  return s
}

async function verrouEcran() {
  try { verrou = await navigator.wakeLock?.request('screen') } catch { verrou = null }
}
function auRetour() { if (document.visibilityState === 'visible' && etat.statut === 'enregistre') verrouEcran() }
function avantFermeture(e) { e.preventDefault(); e.returnValue = '' }

async function sauverEtat() {
  if (!infos || !partie) return
  try {
    await set(CLE_ETAT, {
      id: infos.id, promotion: infos.promotion, titre: infos.titre, enseignant: infos.enseignant,
      horaire_id: infos.horaire_id, debut: infos.debut, partie: partie.n, fichier: partie.fichier,
      secondesSauvees: partie.secondesSauvees, parties: infos.parties, surDisque: !!infos.dossier,
      maj_le: new Date().toISOString(),
    })
  } catch { /* ignoré */ }
}

function envoyerInfos(fin = null) {
  mettreEnFile({
    table: 'enregistrements', remplacer: true,
    ligne: {
      id: infos.id, promotion_id: infos.promotion.id, horaire_id: infos.horaire_id || null, titre: infos.titre,
      enseignant: infos.enseignant || null, debut: infos.debut, fin, parties: infos.parties,
    },
  })
}

function ecrire(p, blob) {
  fileEcriture = fileEcriture.then(async () => {
    p.tampon.push(blob)
    const aEcrire = new Blob(p.tampon, { type: 'audio/webm' })
    try {
      if (infos.dossier) p.octets = await D.ajouterAuFichier(infos.dossier, p.fichier, aEcrire)
      else { await D.secoursAjouter(p.fichier, aEcrire); p.octets += aEcrire.size }
      p.tampon = []
      p.secondesSauvees = (performance.now() - p.debutPerf) / 1000
      if (p === partie) maj({ derniereSauvegarde: Date.now(), octetsPartie: p.octets, erreurEcriture: '' })
      await sauverEtat()
    } catch (e) {
      // on garde le morceau en mémoire et on réessaie à la minute suivante
      maj({ erreurEcriture: "Écriture sur le disque impossible (disque plein ou dossier déplacé ?). Le son est gardé en mémoire, nouvel essai dans 1 minute. " + (e?.message || '') })
    }
  })
  return fileEcriture
}

function nouvellePartie(n) {
  const p = { n, fichier: nomFichier(n), debutPerf: performance.now(), octets: 0, secondesSauvees: 0, tampon: [] }
  const r = new MediaRecorder(destination.stream, { mimeType: typeAudio(), audioBitsPerSecond: DEBIT })
  r.ondataavailable = (e) => { if (e.data && e.data.size) ecrire(p, e.data) }
  r.start(TRANCHE_MS)
  partie = p
  recorder = r
  maj({ partie: n, octetsPartie: 0, secondesPartie: 0 })
  sauverEtat()
  return { p, r }
}

async function finirPartie(p, r) {
  const arretPerf = performance.now()
  await new Promise((ok) => {
    if (r.state === 'inactive') return ok()
    r.onstop = ok
    try { r.stop() } catch { ok() }
  })
  await fileEcriture
  const dureeMs = arretPerf - p.debutPerf
  let taille = p.octets
  try {
    if (infos.dossier) {
      const fichier = await D.lireFichier(infos.dossier, p.fichier)
      const corrige = await inscrireDuree(fichier, dureeMs)
      if (corrige !== fichier) await D.remplacerFichier(infos.dossier, p.fichier, corrige)
      taille = corrige.size
    } else {
      const brut = await D.secoursLire(p.fichier)
      const corrige = await inscrireDuree(brut, dureeMs)
      D.telechargerBlob(corrige, p.fichier)
      await D.secoursEffacer(p.fichier)
      taille = corrige.size
    }
  } catch { /* le fichier reste lisible, sans durée inscrite */ }
  infos.parties = [...infos.parties.filter((x) => x.partie !== p.n),
    { partie: p.n, fichier: p.fichier, duree: Math.round(dureeMs / 1000), taille }]
  envoyerInfos(null)
  maj({ parties: infos.parties })
  await sauverEtat()
}

async function changerDePartie() {
  if (rotation || etat.statut !== 'enregistre') return
  rotation = true
  const ancienne = { p: partie, r: recorder }
  nouvellePartie(ancienne.p.n + 1)        // la nouvelle partie démarre avant l'arrêt de l'ancienne : aucun trou
  try { await finirPartie(ancienne.p, ancienne.r) } finally { rotation = false }
}

/** Mise à jour (chaque seconde) : chronomètre, niveaux, silence, changement de fichier */
export function tic() {
  if (etat.statut !== 'enregistre' || !partie) return
  const maintenant = performance.now()
  const secondesPartie = (maintenant - partie.debutPerf) / 1000
  const niveaux = { micro: niveau(noeuds.micro?.analyseur), meet: niveau(noeuds.meet?.analyseur) }
  const fort = Math.max(niveaux.micro ?? 0, niveaux.meet ?? 0)
  if (fort < SEUIL_SILENCE) silenceDepuis ??= maintenant
  else silenceDepuis = null
  const silence = silenceDepuis !== null && maintenant - silenceDepuis > SILENCE_S * 1000
  const secondesTotal = (maintenant - debutPerf) / 1000
  document.title = `● REC ${formatTemps(secondesTotal)} — E-SCHOOL`
  maj({ secondesPartie, secondesTotal, niveaux, silence })
  if (secondesPartie >= DUREE_PARTIE_S) changerDePartie()
}

function nettoyer() {
  clearInterval(minuteur)
  debrancher('meet'); debrancher('micro')
  try { ctx?.close() } catch { /* ignoré */ }
  ctx = null; compresseur = null; destination = null; recorder = null
  try { verrou?.release() } catch { /* ignoré */ }
  verrou = null
  window.removeEventListener('beforeunload', avantFermeture)
  document.removeEventListener('visibilitychange', auRetour)
  if (titreOrigine) document.title = titreOrigine
}

// ---------------------------------------------------------------- Actions publiques
/**
 * Démarre l'enregistrement (à appeler depuis un clic).
 * options : { promotion: {id, nom}, titre, enseignant, horaire_id, micro, meet, dossier, reprise }
 */
export async function demarrer(options) {
  if (enCours()) return false
  const { promotion, titre, enseignant = '', horaire_id = null, micro = true, meet = true, dossier = null, reprise = null } = options
  maj({ ...ETAT_INITIAL, statut: 'preparation' })
  try {
    if (!micro && !meet) throw new Error('AUCUNE_SOURCE')
    // (l'autorisation du dossier est demandée avant, par son propre bouton)
    if (dossier && (await D.autorisation(dossier, false)) !== 'granted') throw new Error('DOSSIER')
    if (meet) flux.meet = await capturerMeet()
    if (micro) {
      flux.micro = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      })
    }
    ctx = new AudioContext()
    if (ctx.state === 'suspended') await ctx.resume()
    destination = ctx.createMediaStreamDestination()
    destination.channelCount = 1
    destination.channelCountMode = 'explicit'
    destination.channelInterpretation = 'speakers'
    // égalise les voix fortes et faibles (enseignant près du micro, étudiants à distance)
    compresseur = ctx.createDynamicsCompressor()
    compresseur.threshold.value = -26; compresseur.knee.value = 18; compresseur.ratio.value = 3
    compresseur.attack.value = 0.01; compresseur.release.value = 0.25
    compresseur.connect(destination)
    brancher('meet'); brancher('micro')

    infos = {
      id: reprise?.id ?? crypto.randomUUID(), promotion, titre: (titre || '').trim() || 'Cours',
      enseignant: (enseignant || '').trim(), horaire_id, debut: reprise?.debut ?? new Date().toISOString(),
      dossier, parties: reprise?.parties ?? [], signets: [],
    }
    envoyerInfos(null)
    debutPerf = performance.now()
    titreOrigine = titreOrigine || document.title
    window.addEventListener('beforeunload', avantFermeture)
    document.addEventListener('visibilitychange', auRetour)
    verrouEcran()
    maj({
      statut: 'enregistre', titre: infos.titre, promotion, debut: infos.debut, parties: infos.parties,
      surDisque: !!dossier, meetPerdu: false, signets: [],
    })
    nouvellePartie((reprise?.partie ?? 0) + 1)
    minuteur = setInterval(tic, 1000)
    return true
  } catch (e) {
    nettoyer()
    maj({ ...ETAT_INITIAL, erreur: messageErreur(e) })
    return false
  }
}

/** Reconnecte le son de Meet après une coupure du partage (à appeler depuis un clic) */
export async function reconnecterMeet() {
  if (etat.statut !== 'enregistre') return
  try {
    flux.meet = await capturerMeet()
    brancher('meet')
    maj({ meetPerdu: false, erreur: '' })
  } catch (e) {
    maj({ erreur: messageErreur(e) })
  }
}

export function marquer(libelle) {
  if (etat.statut !== 'enregistre' || !partie) return null
  const s = {
    id: crypto.randomUUID(), enregistrement_id: infos.id, partie: partie.n,
    seconde: Math.floor((performance.now() - partie.debutPerf) / 1000),
    libelle: (libelle || '').trim() || `Moment important ${etat.signets.length + 1}`,
  }
  mettreEnFile({ table: 'signets', ligne: s })
  maj({ signets: [...etat.signets, s] })
  return s
}

export function renommerSignet(id, libelle) {
  const s = etat.signets.find((x) => x.id === id)
  if (!s) return
  const nouveau = { ...s, libelle: (libelle || '').trim() || s.libelle }
  mettreEnFile({ table: 'signets', ligne: nouveau, remplacer: true })
  maj({ signets: etat.signets.map((x) => (x.id === id ? nouveau : x)) })
}

export async function arreter() {
  if (etat.statut !== 'enregistre') return
  maj({ statut: 'finalisation' })
  clearInterval(minuteur)
  while (rotation) await new Promise((ok) => setTimeout(ok, 200))
  try { await finirPartie(partie, recorder) } catch { /* ignoré */ }
  envoyerInfos(new Date().toISOString())
  nettoyer()
  try { await del(CLE_ETAT) } catch { /* ignoré */ }
  const bilan = { titre: infos.titre, parties: infos.parties, signets: etat.signets }
  partie = null
  maj({ ...ETAT_INITIAL, dernier: bilan })
}

// ---------------------------------------------------------------- Après une coupure (courant, fermeture de Chrome…)
export async function enregistrementInterrompu() {
  if (enCours()) return null
  try { return (await get(CLE_ETAT)) ?? null } catch { return null }
}

/** Inscrit la durée dans le dernier fichier et clôt l'enregistrement interrompu */
export async function reparer(interrompu, dossier) {
  const dureeMs = Math.max(1, interrompu.secondesSauvees) * 1000
  let taille = null
  try {
    if (interrompu.surDisque && dossier && (await D.autorisation(dossier, true)) === 'granted') {
      const f = await D.lireFichier(dossier, interrompu.fichier)
      const c = await inscrireDuree(f, dureeMs)
      if (c !== f) await D.remplacerFichier(dossier, interrompu.fichier, c)
      taille = c.size
    } else if (!interrompu.surDisque) {
      const brut = await D.secoursLire(interrompu.fichier)
      if (brut.size) {
        const c = await inscrireDuree(brut, dureeMs)
        D.telechargerBlob(c, interrompu.fichier)
        taille = c.size
      }
      await D.secoursEffacer(interrompu.fichier)
    }
  } catch { /* fichier absent : on clôt quand même */ }
  const parties = [...(interrompu.parties || []).filter((x) => x.partie !== interrompu.partie),
    { partie: interrompu.partie, fichier: interrompu.fichier, duree: Math.round(dureeMs / 1000), taille }]
  mettreEnFile({
    table: 'enregistrements', remplacer: true,
    ligne: {
      id: interrompu.id, promotion_id: interrompu.promotion.id, horaire_id: interrompu.horaire_id || null,
      titre: interrompu.titre, enseignant: interrompu.enseignant || null, debut: interrompu.debut,
      fin: interrompu.maj_le, parties,
    },
  })
  try { await del(CLE_ETAT) } catch { /* ignoré */ }
  return { ...interrompu, parties }
}
