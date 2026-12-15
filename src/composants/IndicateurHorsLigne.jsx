import { useEffect, useRef, useState } from 'react'
import Icone from './Icone'
import { useEnLigne } from './useEnLigne'

// Petit bouton « Hors ligne » (en haut à droite), avec une bulle d'explication
export default function IndicateurHorsLigne({ compact = false, className = '' }) {
  const enLigne = useEnLigne()
  const [ouvert, setOuvert] = useState(false)
  const minuteur = useRef(0)
  useEffect(() => () => clearTimeout(minuteur.current), [])
  if (enLigne) return null
  const basculer = () => {
    setOuvert((o) => !o)
    clearTimeout(minuteur.current)
    minuteur.current = setTimeout(() => setOuvert(false), 3500)
  }
  return (
    <button type="button" className={`indic-hl ${compact ? 'compact' : ''} ${ouvert ? 'ouvert' : ''} ${className}`} onClick={basculer} aria-label="Hors ligne">
      <Icone nom="horsligne" epais={2.2} />{!compact && 'Hors ligne'}
      <span className="bulle">Pas de connexion : affichage des dernières données enregistrées sur cet appareil.</span>
    </button>
  )
}
