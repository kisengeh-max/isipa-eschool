import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import Icone from './Icone'

// Panneau latéral (à droite sur ordinateur, par le bas sur téléphone)
export default function Panneau({ titre, sousTitre, onFermer, children }) {
  useEffect(() => {
    const echap = (e) => { if (e.key === 'Escape') onFermer() }
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [onFermer])
  // Affichée directement dans <body> : toujours centrée à l'écran, quelle que soit la page
  return createPortal(
    <div className="voile panneau-voile" onMouseDown={(e) => { if (e.target === e.currentTarget) onFermer() }}>
      <aside className="panneau" role="dialog" aria-modal="true" aria-label={titre}>
        <div className="titre-vue" style={{ marginBottom: 8, alignItems: 'flex-start' }}>
          <div><h3 style={{ fontSize: '1.25rem', fontWeight: 900 }}>{titre}</h3>{sousTitre}</div>
          <button className="icone-bouton" onClick={onFermer} aria-label="Fermer"><Icone nom="fermer" epais={2.4} /></button>
        </div>
        {children}
      </aside>
    </div>
  , document.body)
}
