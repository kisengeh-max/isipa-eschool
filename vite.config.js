import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = env.VITE_BASE || '/isipa-idiofa/'
  return {
    base,
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icones/apple-touch-icon.png', 'icones/favicon.png', 'icones/logo.png'],
        manifest: {
          name: 'ISIPA E-SCHOOL',
          short_name: 'E-SCHOOL',
          description: 'Cours en ligne, horaires et replays de l\'ISIPA Idiofa',
          lang: 'fr',
          start_url: base,
          scope: base,
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#f6f8ff',
          theme_color: '#f6f8ff',
          icons: [
            { src: 'icones/icone-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        },
        workbox: {
          navigateFallback: base + 'index.html',
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          // V3 : réception des notifications (public/sw-push.js)
          importScripts: ['sw-push.js'],
          globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
          // Outils réservés au chef de section (lecture Excel / PDF) : non préchargés sur les téléphones des étudiants
          globIgnores: ['**/xlsx-*.js', '**/pdf-*.js', '**/pdf.worker*']
        }
      })
    ]
  }
})
