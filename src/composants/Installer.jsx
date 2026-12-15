import { useEffect, useState } from 'react'
import Icone from './Icone'

// Propose l'installation de l'application (Android / Windows) ou explique la marche à suivre (iPhone)
export default function Installer() {
  const [invite, setInvite] = useState(null)
  const [installee, setInstallee] = useState(
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
  )
  const iPhone = /iphone|ipad|ipod/i.test(navigator.userAgent)

  useEffect(() => {
    const avant = (e) => { e.preventDefault(); setInvite(e) }
    const apres = () => setInstallee(true)
    window.addEventListener('beforeinstallprompt', avant)
    window.addEventListener('appinstalled', apres)
    return () => {
      window.removeEventListener('beforeinstallprompt', avant)
      window.removeEventListener('appinstalled', apres)
    }
  }, [])

  if (installee) return null
  if (invite) {
    return (
      <button className="bouton fantome plein" onClick={async () => { invite.prompt(); await invite.userChoice; setInvite(null) }}>
        <Icone nom="installer" /> Installer l'application
      </button>
    )
  }
  if (iPhone) {
    return (
      <p className="aide centre" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nom="partager" taille={18} />
        <span>iPhone : touchez <strong>Partager</strong> puis <strong>Sur l'écran d'accueil</strong>.</span>
      </p>
    )
  }
  return null
}
