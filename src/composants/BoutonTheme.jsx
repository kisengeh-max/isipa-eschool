import Icone from './Icone'
import { useTheme } from './useTheme'

export default function BoutonTheme({ avecTexte = false, className = 'icone-bouton' }) {
  const [theme, basculer] = useTheme()
  const sombre = theme === 'sombre'
  return (
    <button type="button" className={className} onClick={basculer} aria-label={sombre ? 'Passer au fond blanc' : 'Passer au fond sombre'} title={sombre ? 'Fond blanc' : 'Fond sombre'}>
      <Icone nom={sombre ? 'soleil' : 'lune'} />{avecTexte && (sombre ? 'Fond blanc' : 'Fond sombre')}
    </button>
  )
}
