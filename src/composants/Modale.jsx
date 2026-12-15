import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import Icone from './Icone'

export default function Modale({ titre, onFermer, children, large = false }) {
  useEffect(() => {
    const echap = (e) => { if (e.key === 'Escape' && onFermer) onFermer() }
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [onFermer])

  // Affichée directement dans <body> : toujours centrée à l'écran, quelle que soit la page
  return createPortal(
    <div className="voile" onMouseDown={(e) => { if (e.target === e.currentTarget && onFermer) onFermer() }}>
      <div className={`modale ${large ? 'large' : ''}`} role="dialog" aria-modal="true" aria-label={titre}>
        <div className="modale-entete">
          <h2>{titre}</h2>
          {onFermer && <button className="icone-bouton" onClick={onFermer} aria-label="Fermer"><Icone nom="fermer" epais={2.4} /></button>}
        </div>
        <div className="modale-corps">{children}</div>
      </div>
    </div>
  , document.body)
}
