// Vidéos d'aide (page « Assistance vidéo »).
// fichier : null tant que la vidéo n'est pas prête ; ensuite 'videos/aide-1.mp4' (dossier public/videos).
// pour : 'chef' (chefs uniquement) ou 'tous' (chefs et étudiants).
export const VIDEOS = [
  {
    id: 'aide-1', numero: 1, pour: 'chef', fichier: null, affiche: null, duree: '5 min',
    titre: 'Bienvenue, chef de section',
    resume: "Se connecter, découvrir l'application, la barre du bas et le gros bouton central, changer son mot de passe, installer l'application.",
  },
  {
    id: 'aide-2', numero: 2, pour: 'chef', fichier: null, affiche: null, duree: '7 min',
    titre: 'Étudiants et horaires',
    resume: 'Ajouter ou importer les étudiants, envoyer les codes, la fiche étudiant, suspendre un compte, les promotions, les horaires et le calendrier.',
  },
  {
    id: 'aide-3', numero: 3, pour: 'chef', fichier: null, affiche: null, duree: '8 min',
    titre: 'Cours en salle, replays et messages',
    resume: "Enregistrer un cours sur l'ordinateur de la salle, déposer les fichiers sur Drive, gérer les replays, écrire aux étudiants et faire des annonces.",
  },
  {
    id: 'aide-4', numero: 4, pour: 'tous', fichier: null, affiche: null, duree: '5 min',
    titre: "Guide de l'étudiant",
    resume: 'Se connecter avec son nom et son code, rejoindre le cours, réécouter et télécharger les replays, écrire au chef de section, recevoir les notifications.',
  },
]

export const videosPour = (role) => VIDEOS.filter((v) => role === 'chef' || v.pour === 'tous')

export const marquerVue = (id) => { try { localStorage.setItem('aide-vue-' + id, '1') } catch { /* ignoré */ } }
export const estVue = (id) => { try { return localStorage.getItem('aide-vue-' + id) === '1' } catch { return false } }
