// Envoi des codes et des messages : WhatsApp, SMS, fiches imprimables (V1.6)
import { supabase, appelerFonction } from './supabase'
import { numeroInternational, adresseApplication } from './whatsapp'
import { NOM_APP } from '../config'

export { lienWhatsApp, messageCode } from './whatsapp'

const iPhone = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

/** Lien SMS prérempli (ouvre l'application Messages du téléphone) */
export function lienSMS(numero, message) {
  const n = numeroInternational(numero)
  if (!n) return null
  return `sms:+${n}${iPhone() ? '&' : '?'}body=${encodeURIComponent(message)}`
}

/** Lien email prérempli (ouvre l'application de messagerie) */
export function lienEmail(email, sujet, message) {
  if (!email) return null
  return `mailto:${email}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(message)}`
}

/** Codes en attente d'envoi ({ id: 'AB-1234' }) — seulement pour les étudiants pas encore connectés */
export async function lireCodes(ids) {
  if (!ids.length) return { codes: {} }
  const { data, erreur } = await appelerFonction('gerer-etudiant', { action: 'codes_lire', etudiant_ids: ids })
  if (erreur) return { erreur }
  return { codes: data.codes || {} }
}

/** Note l'envoi du code (canal : whatsapp | sms | fiche) */
export async function marquerEnvoye(ids, canal) {
  if (!ids.length) return
  await supabase.from('etudiants').update({ code_envoye_le: new Date().toISOString(), code_envoye_par: canal }).in('id', ids)
}

/** Statut du code d'un étudiant, pour l'affichage */
export function statutCode(e) {
  if (e.derniere_connexion) return { texte: 'Connecté', classe: 'verte', icone: 'coche' }
  if (e.code_envoye_le) {
    const canal = { whatsapp: 'WhatsApp', sms: 'SMS', fiche: 'Fiche' }[e.code_envoye_par] || 'Envoyé'
    const d = new Date(e.code_envoye_le)
    return { texte: `${canal} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, classe: 'bleue', icone: 'message' }
  }
  return { texte: 'Code non envoyé', classe: 'grise', icone: 'sablier' }
}

/** État d'accès de l'étudiant (actif, bloqué jusqu'à…, suspendu) */
export function etatAcces(e) {
  if (!e.actif) return { bloque: true, texte: 'Suspendu', detail: "jusqu'à nouvel ordre" }
  if (e.bloque_jusqu && new Date(e.bloque_jusqu) > new Date()) {
    const d = new Date(e.bloque_jusqu)
    const t = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    return { bloque: true, texte: `Bloqué jusqu'au ${t}`, detail: `jusqu'au ${t}` }
  }
  return { bloque: false, texte: 'Actif' }
}

const echapper = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

/**
 * Fiches imprimables : coupons à découper (nom, filière, code, adresse).
 * La fenêtre doit être ouverte directement au clic (sinon le navigateur la bloque) : on l'ouvre d'abord, on la remplit ensuite.
 */
export function ouvrirFenetreFiches() {
  const f = window.open('', '_blank')
  if (f) f.document.write('<p style="font-family:sans-serif;padding:20px">Préparation des fiches…</p>')
  return f
}

export function remplirFiches(fenetre, fiches) {
  if (!fenetre) return
  const adresse = adresseApplication()
  const coupons = fiches.map((x) => `
    <div class="coupon">
      <div class="app">${echapper(NOM_APP)}</div>
      <div class="nom">${echapper(x.nom)}</div>
      <div class="fil">${echapper(x.filiere || '')}</div>
      <div class="lib">Votre code d'accès</div>
      <div class="code">${echapper(x.code)}</div>
      <div class="adr">${echapper(adresse)}</div>
      <div class="note">Connectez-vous avec votre nom et ce code. Code personnel : ne le partagez pas.</div>
    </div>`).join('')
  fenetre.document.open()
  fenetre.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiches des codes</title>
  <style>
    @page{size:A4;margin:10mm}
    body{font-family:Arial,sans-serif;margin:0;color:#0a1550}
    .barre{padding:12px;text-align:center}
    .barre button{font-size:16px;padding:10px 20px;border-radius:10px;border:0;background:#fef605;font-weight:bold}
    .grille{display:grid;grid-template-columns:1fr 1fr;gap:0}
    .coupon{border:1px dashed #8890b5;padding:12px 14px;page-break-inside:avoid;min-height:62mm;box-sizing:border-box}
    .app{font-size:11px;font-weight:bold;letter-spacing:2px;color:#0047d8}
    .nom{font-size:15px;font-weight:bold;margin-top:6px}
    .fil{font-size:12px;color:#4a5590}
    .lib{font-size:11px;margin-top:8px;color:#4a5590}
    .code{font-family:monospace;font-size:26px;font-weight:bold;letter-spacing:4px;margin:2px 0 6px}
    .adr{font-size:11px;word-break:break-all}
    .note{font-size:9px;color:#6b75a8;margin-top:4px}
    @media print{.barre{display:none}}
  </style></head><body>
  <div class="barre"><button onclick="print()">Imprimer</button></div>
  <div class="grille">${coupons}</div>
  <script>setTimeout(function(){print()},400)</script>
  </body></html>`)
  fenetre.document.close()
}
