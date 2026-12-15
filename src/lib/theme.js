// Thème clair (par défaut) / sombre, mémorisé sur l'appareil
const CLE = 'isipa-theme'
export function lireTheme() {
  try { return localStorage.getItem(CLE) === 'sombre' ? 'sombre' : 'clair' } catch { return 'clair' }
}
export function appliquerTheme(theme) {
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'sombre' ? '#050b2e' : '#f6f8ff')
  try { localStorage.setItem(CLE, theme) } catch { /* ignoré */ }
  window.dispatchEvent(new CustomEvent('theme', { detail: theme }))
}
export function basculerTheme() {
  const t = lireTheme() === 'sombre' ? 'clair' : 'sombre'
  appliquerTheme(t)
  return t
}
