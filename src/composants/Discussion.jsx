import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Icone from './Icone'
import { dateISO, ajouterJours, dateLongue } from '../lib/dates'

/*
 * Fenêtre de discussion façon WhatsApp :
 *  - bulles à droite (moi) et à gauche (l'autre), avec petite pointe
 *  - séparateurs de jour, heure dans la bulle
 *  - coches : horloge (en attente), 1 coche (envoyé), 2 coches grises (reçu), 2 coches bleues (lu)
 */

const deux = (n) => String(n).padStart(2, '0')
const heure = (iso) => { const d = new Date(iso); return `${deux(d.getHours())}:${deux(d.getMinutes())}` }

function libelleJour(iso) {
  const j = dateISO(new Date(iso))
  const auj = dateISO()
  if (j === auj) return "Aujourd'hui"
  if (j === ajouterJours(auj, -1)) return 'Hier'
  const t = dateLongue(j)
  return j.slice(0, 4) === auj.slice(0, 4) ? t : `${t} ${j.slice(0, 4)}`
}

/** Rend les adresses web cliquables (sans jamais interpréter de HTML) */
function avecLiens(texte) {
  const morceaux = texte.split(/(https?:\/\/[^\s]+)/g)
  return morceaux.map((m, i) => (/^https?:\/\//.test(m)
    ? <a key={i} href={m} target="_blank" rel="noreferrer noopener">{m}</a>
    : <Fragment key={i}>{m}</Fragment>))
}

export function Coches({ statut }) {
  if (statut === 'attente') return <Icone nom="horloge" className="coches attente" epais={2.2} aria-label="En attente de réseau" />
  if (statut === 'envoye') {
    return <svg className="coches" viewBox="0 0 18 12" aria-label="Envoyé"><path d="M1.5 6.5l3.4 3.4L12 2.5" /></svg>
  }
  return (
    <svg className={`coches ${statut === 'lu' ? 'lu' : ''}`} viewBox="0 0 18 12" aria-label={statut === 'lu' ? 'Lu' : 'Reçu'}>
      <path d="M1 6.5l3.4 3.4L11.5 2.5" /><path d="M7.2 9.1l.8.8L16 2.5" />
    </svg>
  )
}

export default function Discussion({
  titre, sousTitre, avatar, couleur, messages, premierNonLu, onEnvoyer, lectureSeule, onRetour,
  actions, actionsMessage, placeholder = 'Écrire un message', basComposeur, pleinEcran = true, vide,
}) {
  const [texte, setTexte] = useState('')
  const [choisi, setChoisi] = useState(null)
  const zone = useRef(null)
  const champ = useRef(null)
  const dejaPlace = useRef(false)
  const nb = messages.length

  // Au premier affichage : aller au premier message non lu, sinon tout en bas
  useLayoutEffect(() => {
    const z = zone.current
    if (!z || !nb) return
    if (!dejaPlace.current) {
      dejaPlace.current = true
      const nonLu = premierNonLu && z.querySelector('.separateur-non-lus')
      if (nonLu) z.scrollTop = nonLu.offsetTop - 60
      else z.scrollTop = z.scrollHeight
      return
    }
    const presDuBas = z.scrollHeight - z.scrollTop - z.clientHeight < 220
    const dernier = messages[nb - 1]
    if (presDuBas || dernier?.moi) z.scrollTo({ top: z.scrollHeight, behavior: 'smooth' })
  }, [nb])

  // Bloque le défilement de la page derrière la discussion plein écran
  useEffect(() => {
    if (!pleinEcran) return
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = avant }
  }, [pleinEcran])

  function ajuster() {
    const c = champ.current
    if (!c) return
    c.style.height = 'auto'
    c.style.height = Math.min(c.scrollHeight, 130) + 'px'
  }

  function envoyer() {
    const t = texte.trim()
    if (!t || !onEnvoyer) return
    onEnvoyer(t)
    setTexte('')
    requestAnimationFrame(() => { ajuster(); champ.current?.focus() })
  }

  function touche(e) {
    // Ordinateur : Entrée envoie (Maj + Entrée = nouvelle ligne). Téléphone : Entrée = nouvelle ligne.
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault()
      envoyer()
    }
  }

  let jourPrecedent = ''
  return (
    <section className={`discussion ${pleinEcran ? 'plein-ecran' : ''}`} style={couleur ? { '--promo': couleur } : undefined}>
      <header className="disc-entete">
        {onRetour && <button className="icone-bouton transparent" onClick={onRetour} aria-label="Retour"><Icone nom="gauche" epais={2.6} /></button>}
        <span className="disc-avatar">{avatar}</span>
        <div className="disc-qui">
          <strong>{titre}</strong>
          {sousTitre && <small>{sousTitre}</small>}
        </div>
        {actions}
      </header>

      <div className="disc-fil" ref={zone} onClick={(e) => { if (e.target === e.currentTarget) setChoisi(null) }}>
        {nb === 0 && <div className="disc-vide">{vide || 'Aucun message pour le moment.'}</div>}
        {messages.map((m) => {
          const jour = libelleJour(m.envoye_le)
          const nouveauJour = jour !== jourPrecedent
          jourPrecedent = jour
          const acts = actionsMessage?.(m) ?? []
          return (
            <Fragment key={m.id}>
              {nouveauJour && <div className="disc-jour"><span>{jour}</span></div>}
              {premierNonLu === m.id && <div className="separateur-non-lus"><span>Messages non lus</span></div>}
              <div className={`bulle-ligne ${m.moi ? 'moi' : 'autre'}`}>
                <div className={`bulle ${m.moi ? 'moi' : 'autre'} ${choisi === m.id ? 'choisie' : ''}`}
                  onClick={() => acts.length && setChoisi(choisi === m.id ? null : m.id)}>
                  {m.entete && <div className="bulle-entete">{m.entete}</div>}
                  <div className="bulle-texte">{avecLiens(m.contenu)}</div>
                  <div className="bulle-pied">
                    {m.info && <span className="bulle-info">{m.info}</span>}
                    <span>{heure(m.envoye_le)}</span>
                    {m.moi && m.statut && <Coches statut={m.statut} />}
                  </div>
                </div>
                {choisi === m.id && acts.length > 0 && (
                  <div className="bulle-actions">
                    {acts.map((a) => (
                      <button key={a.libelle} className={`bouton petit ${a.danger ? 'danger' : ''}`} onClick={() => { setChoisi(null); a.action() }}>
                        {a.icone && <Icone nom={a.icone} taille={15} />}{a.libelle}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Fragment>
          )
        })}
      </div>

      {lectureSeule ? (
        <div className="disc-lecture-seule">{lectureSeule}</div>
      ) : (
        <div className="disc-composeur">
          {basComposeur}
          <div className="disc-saisie">
            <textarea ref={champ} rows={1} value={texte} placeholder={placeholder} maxLength={4000}
              onChange={(e) => { setTexte(e.target.value); ajuster() }} onKeyDown={touche} aria-label="Message" />
            <button className="disc-envoyer" onClick={envoyer} disabled={!texte.trim()} aria-label="Envoyer">
              <Icone nom="envoyer" epais={2.3} />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
