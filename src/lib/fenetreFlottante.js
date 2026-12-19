// Petite fenêtre qui reste AU-DESSUS de Meet pendant l'enregistrement (Chrome sur ordinateur).
// Elle montre : point rouge « REC », chronomètre, niveaux du son, dernière sauvegarde, alertes,
// et les boutons « Marquer ce moment » et « Arrêter ».
import * as E from './enregistreur'

let fenetre = null

export const fenetrePossible = () => typeof window !== 'undefined' && 'documentPictureInPicture' in window
export const fenetreOuverte = () => !!fenetre && !fenetre.closed

const STYLE = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:linear-gradient(150deg,#0a1a6b,#050b2e 70%);color:#f5f7ff;
  padding:12px 14px;display:flex;flex-direction:column;gap:9px;min-height:100vh;user-select:none}
.haut{display:flex;align-items:center;gap:10px}
.rec{display:inline-flex;align-items:center;gap:7px;font-weight:900;letter-spacing:.08em;font-size:13px;color:#ff6b7d}
.rec i{width:11px;height:11px;border-radius:50%;background:#ff3b52;box-shadow:0 0 0 0 rgba(255,59,82,.7);animation:p 1.4s infinite}
@keyframes p{0%{box-shadow:0 0 0 0 rgba(255,59,82,.7)}70%{box-shadow:0 0 0 9px rgba(255,59,82,0)}100%{box-shadow:0 0 0 0 rgba(255,59,82,0)}}
.temps{font-variant-numeric:tabular-nums;font-weight:900;font-size:22px;margin-left:auto;letter-spacing:.02em}
.partie{font-size:11px;font-weight:800;color:#ffe45c;background:rgba(254,246,5,.12);border:1px solid rgba(254,246,5,.35);padding:2px 8px;border-radius:99px}
.niv{display:grid;grid-template-columns:44px 1fr;gap:6px 8px;align-items:center;font-size:11px;font-weight:800;color:#c9cfe8}
.piste{height:7px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
.piste b{display:block;height:100%;width:0;border-radius:9px;background:linear-gradient(90deg,#2ee59d,#fef605 75%,#ff6b7d);transition:width .25s}
.info{font-size:11px;color:#9aa4d4;font-weight:600}
.alerte{display:none;font-size:11.5px;font-weight:800;color:#2a1d00;background:#ffcf6b;border-radius:9px;padding:6px 9px}
.alerte.on{display:block}
.boutons{display:flex;gap:8px;margin-top:auto}
button{flex:1;border:0;border-radius:11px;min-height:38px;font:inherit;font-weight:900;font-size:13px;cursor:pointer}
#marquer{background:linear-gradient(135deg,#fff86b,#fef605 45%,#ffc400);color:#0a1550}
#arreter{background:rgba(255,59,82,.16);color:#ff8a98;border:1px solid rgba(255,59,82,.5);flex:.8}
#arreter.confirmer{background:#ff3b52;color:#fff}
#meet{display:none;background:#2ee59d;color:#05311f}
#meet.on{display:block}
.flash{animation:f .6s}
@keyframes f{0%{transform:scale(1)}40%{transform:scale(1.06);box-shadow:0 0 0 4px rgba(254,246,5,.4)}100%{transform:scale(1)}}
`

const MODELE = `
<div class="haut"><span class="rec"><i></i>REC</span><span class="partie" id="partie">Partie 1</span><span class="temps" id="temps">00:00:00</span></div>
<div class="niv">
  <span id="l-micro">Micro</span><div class="piste"><b id="n-micro"></b></div>
  <span id="l-meet">Meet</span><div class="piste"><b id="n-meet"></b></div>
</div>
<div class="info" id="info">Préparation…</div>
<div class="alerte" id="alerte"></div>
<div class="boutons">
  <button id="meet">Reconnecter Meet</button>
  <button id="marquer">Marquer ce moment</button>
  <button id="arreter">Arrêter</button>
</div>`

export async function ouvrirFenetre() {
  if (!fenetrePossible()) return false
  if (fenetreOuverte()) { fenetre.focus(); return true }
  const w = await window.documentPictureInPicture.requestWindow({ width: 340, height: 215 })
  fenetre = w
  const doc = w.document
  doc.title = 'E-SCHOOL — enregistrement'
  const style = doc.createElement('style')
  style.textContent = STYLE
  doc.head.appendChild(style)
  doc.body.innerHTML = MODELE
  const $ = (id) => doc.getElementById(id)

  let confirmation = 0
  let messageJusqu = 0
  $('marquer').addEventListener('click', () => {
    const s = E.marquer()
    if (s) {
      $('marquer').classList.remove('flash'); void $('marquer').offsetWidth; $('marquer').classList.add('flash')
      $('info').textContent = `Signet ajouté à ${E.formatTemps(s.seconde)} (partie ${s.partie})`
      messageJusqu = Date.now() + 4000
    }
  })
  $('arreter').addEventListener('click', () => {
    if (Date.now() - confirmation < 4000) { E.arreter(); return }
    confirmation = Date.now()
    $('arreter').textContent = 'Confirmer ?'
    $('arreter').classList.add('confirmer')
    setTimeout(() => { $('arreter').textContent = 'Arrêter'; $('arreter').classList.remove('confirmer') }, 4000)
  })
  $('meet').addEventListener('click', () => E.reconnecterMeet())

  const rendu = (s) => {
    if (s.statut === 'arret') { try { w.close() } catch { /* ignoré */ } return }
    $('temps').textContent = E.formatTemps(s.secondesTotal)
    $('partie').textContent = s.statut === 'finalisation' ? 'Finalisation…' : `Partie ${s.partie}`
    for (const n of ['micro', 'meet']) {
      const v = s.niveaux?.[n]
      $('l-' + n).style.opacity = v === null || v === undefined ? '.35' : '1'
      $('n-' + n).style.width = `${Math.round((v ?? 0) * 100)}%`
    }
    if (Date.now() > messageJusqu) {
      const il = s.derniereSauvegarde ? Math.round((Date.now() - s.derniereSauvegarde) / 1000) : null
      $('info').textContent = il === null ? 'Première sauvegarde dans moins d\'1 minute'
        : `Sauvegardé il y a ${il} s · ${(s.octetsPartie / 1048576).toFixed(1).replace('.', ',')} Mo · ${s.signets.length} signet(s)`
    }
    const alertes = []
    if (s.meetPerdu) alertes.push('Le son de Meet est coupé (partage arrêté).')
    if (s.silence) alertes.push('Aucun son depuis 2 minutes : vérifiez le micro et Meet.')
    if (s.erreurEcriture) alertes.push('Problème d\'écriture sur le disque : son gardé en mémoire.')
    $('alerte').textContent = alertes.join(' ')
    $('alerte').classList.toggle('on', alertes.length > 0)
    $('meet').classList.toggle('on', !!s.meetPerdu)
  }
  const desabonner = E.abonner(rendu)
  // cette fenêtre reste visible : elle fait avancer le chronomètre même quand Chrome ralentit l'onglet caché
  const t = w.setInterval(() => E.tic(), 1000)
  w.addEventListener('pagehide', () => { desabonner(); w.clearInterval(t); fenetre = null })
  return true
}

export function fermerFenetre() {
  try { fenetre?.close() } catch { /* ignoré */ }
  fenetre = null
}
