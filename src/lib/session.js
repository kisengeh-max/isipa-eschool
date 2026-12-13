// Rôle mémorisé sur l'appareil pour ouvrir le bon espace, même hors ligne
const CLE = 'isipa-role'
export const lireRole = () => { try { return localStorage.getItem(CLE) } catch { return null } }
export const ecrireRole = (r) => { try { r ? localStorage.setItem(CLE, r) : localStorage.removeItem(CLE) } catch { /* ignoré */ } }
