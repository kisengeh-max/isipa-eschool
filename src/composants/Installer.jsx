import { useEffect, useState } from 'react'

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
      <button className="bouton secondaire plein" onClick={async () => { invite.prompt(); await invite.userChoice; setInvite(null) }}>
        📲 Installer l'application
      </button>
    )
  }
  if (iPhone) {
    return (
      <p className="aide">
        📲 iPhone : dans Safari, touchez <strong>Partager</strong> puis <strong>Sur l'écran d'accueil</strong>.
        Indispensable pour garder vos données hors ligne.
      </p>
    )
  }
  return null
}
