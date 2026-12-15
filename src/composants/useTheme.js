import { useEffect, useState } from 'react'
import { lireTheme, basculerTheme } from '../lib/theme'

export function useTheme() {
  const [theme, setTheme] = useState(lireTheme())
  useEffect(() => {
    const maj = (e) => setTheme(e.detail)
    window.addEventListener('theme', maj)
    return () => window.removeEventListener('theme', maj)
  }, [])
  return [theme, () => setTheme(basculerTheme())]
}
