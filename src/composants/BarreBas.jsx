import { useEffect, useState } from 'react'
import Icone from './Icone'
import { LOGO } from '../config'

/*
 * Barre du bas (téléphone), inspirée de FALCORA :
 *  - barre flottante arrondie, 4 boutons + un gros rond central avec le blason ISIPA
 *  - fond clair : barre bleue, rond blanc · fond sombre : barre blanche, rond bleu
 *  - le rond central ouvre un éventail avec les autres fonctions
 *
 * gauche / droite : 2 boutons chacun { cle, libelle, icone, actif, badge, action }
 * eventail : [{ cle, libelle, icone, action, danger }] · vedette : contenu mis en avant en haut de l'éventail
 */
export default function BarreBas({ gauche, droite, eventail, vedette, libelleCentre = 'Plus de fonctions' }) {
  const [ouvert, setOuvert] = useState(false)

  useEffect(() => {
    if (!ouvert) return
    const touche = (e) => { if (e.key === 'Escape') setOuvert(false) }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [ouvert])

  const vibrer = () => { try { navigator.vibrate?.(12) } catch { /* ignoré */ } }
  const lancer = (f) => { setOuvert(false); f?.() }

  const Bouton = ({ b }) => (
    <button className={`bb-bouton ${b.actif ? 'actif' : ''}`} onClick={() => lancer(b.action)} aria-current={b.actif ? 'page' : undefined}>
      <span className="avec-badge">
        <Icone nom={b.icone} />
        {b.badge > 0 && <b className="badge">{b.badge > 99 ? '99+' : b.badge}</b>}
      </span>
      <span className="bb-libelle">{b.libelle}</span>
    </button>
  )

  return (
    <>
      {ouvert && (
        <div className="bb-voile" onClick={() => setOuvert(false)}>
          <div className="bb-eventail" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={libelleCentre}>
            {vedette && <div className="bb-vedette">{vedette(() => setOuvert(false))}</div>}
            <div className="bb-grille">
              {eventail.filter(Boolean).map((t, i) => (
                <button key={t.cle} className={`bb-tuile ${t.danger ? 'danger' : ''}`} style={{ '--i': i }} onClick={() => lancer(t.action)}>
                  <span className="bb-rond">
                    <Icone nom={t.icone} />
                    {t.badge > 0 && <b className="badge">{t.badge > 99 ? '99+' : t.badge}</b>}
                  </span>
                  <span>{t.libelle}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <nav className="barre-bas" aria-label="Navigation">
        {gauche.map((b) => <Bouton key={b.cle} b={b} />)}
        <button className={`bb-centre ${ouvert ? 'ouvert' : ''}`} onClick={() => { vibrer(); setOuvert(!ouvert) }}
          aria-label={ouvert ? 'Fermer' : libelleCentre} aria-expanded={ouvert}>
          <img src={LOGO} alt="" draggable="false" />
        </button>
        {droite.map((b) => <Bouton key={b.cle} b={b} />)}
      </nav>
    </>
  )
}
