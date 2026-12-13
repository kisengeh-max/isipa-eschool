import { useEffect } from 'react'

export default function Modale({ titre, onFermer, children, large = false }) {
  useEffect(() => {
    const echap = (e) => { if (e.key === 'Escape' && onFermer) onFermer() }
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [onFermer])

  return (
    <div className="modale-fond" onMouseDown={(e) => { if (e.target === e.currentTarget && onFermer) onFermer() }}>
      <div className={`modale ${large ? 'large' : ''}`} role="dialog" aria-modal="true" aria-label={titre}>
        <div className="modale-entete">
          <h2>{titre}</h2>
          {onFermer && <button className="bouton-icone" onClick={onFermer} aria-label="Fermer">✕</button>}
        </div>
        <div className="modale-corps">{children}</div>
      </div>
    </div>
  )
}
