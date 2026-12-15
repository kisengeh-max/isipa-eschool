import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { appliquerTheme, lireTheme } from './lib/theme'
import './styles.css'

// Thème clair par défaut (ou le choix mémorisé sur l'appareil), appliqué avant le premier affichage
appliquerTheme(lireTheme())

// Mise à jour automatique : dès qu'une nouvelle version est publiée, l'application la charge
// (vérification au démarrage, toutes les 30 minutes et à chaque retour sur l'application)
registerSW({
  immediate: true,
  onRegisteredSW(_url, enregistrement) {
    if (!enregistrement) return
    const verifier = () => { if (navigator.onLine) enregistrement.update().catch(() => {}) }
    setInterval(verifier, 30 * 60 * 1000)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier() })
  },
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
)
