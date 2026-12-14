// Liens WhatsApp préremplis (gratuit : le chef de section appuie sur « Envoyer »)

/** Numéro au format international sans « + » (RDC = 243) */
export function numeroInternational(numero) {
  let n = String(numero || '').replace(/[^\d+]/g, '')
  if (n.startsWith('+')) n = n.slice(1)
  else if (n.startsWith('00')) n = n.slice(2)
  else if (n.startsWith('0')) n = '243' + n.slice(1)
  else if (n.length === 9) n = '243' + n
  return n.replace(/\D/g, '')
}

export function adresseApplication() {
  return window.location.origin + import.meta.env.BASE_URL
}

export function messageCode(nom, code) {
  return `Bonjour ${nom},\n\n` +
    `Voici votre code d'accès à l'application ISIPA E-SCHOOL : *${code}*\n\n` +
    `Pour vous connecter, ouvrez ${adresseApplication()} puis saisissez :\n` +
    `• votre nom : ${nom}\n` +
    `• votre code : ${code}\n\n` +
    `Ce code est personnel : ne le partagez avec personne.`
}

export function lienWhatsApp(numero, message) {
  const n = numeroInternational(numero)
  if (!n) return null
  return `https://wa.me/${n}?text=${encodeURIComponent(message)}`
}
