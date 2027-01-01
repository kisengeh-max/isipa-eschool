import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { dateISO } from '../../lib/dates'
import { permission, notificationsPossibles } from '../../lib/notifications'
import { VIDEOS, estVue } from '../../lib/videos'
import Icone from '../../composants/Icone'

/*
 * « Premiers pas » : ce qu'il reste à faire pour que l'application soit prête.
 * Chaque étape se coche toute seule quand elle est faite. La carte disparaît à 100 %.
 */
export default function PremiersPas({ promos, etudiants }) {
  const navigate = useNavigate()
  const [horairesAVenir, setHorairesAVenir] = useState(null)
  const [drive, setDrive] = useState(null)

  useEffect(() => {
    supabase.from('horaires').select('id', { count: 'exact', head: true }).gte('date', dateISO())
      .then(({ count }) => setHorairesAVenir(count ?? 0))
    supabase.from('reglages').select('cle, valeur').in('cle', ['drive_dossier', 'google_cle'])
      .then(({ data }) => setDrive((data ?? []).filter((r) => r.valeur).length === 2))
  }, [])

  if (horairesAVenir === null || drive === null || !promos.length) return null

  const videosChef = VIDEOS.filter((v) => v.pour === 'chef' && v.fichier)
  const etapes = [
    videosChef.length > 0 && {
      texte: "Regarder les vidéos d'aide", fait: videosChef.every((v) => estVue(v.id)), aller: '/chef/aide',
    },
    { texte: 'Mettre le lien Meet de chaque promotion', fait: promos.every((p) => p.lien_meet), aller: '/chef/promotions' },
    { texte: 'Ajouter les étudiants', fait: etudiants.length > 0, aller: '/chef/etudiants' },
    { texte: "Envoyer les codes : un premier étudiant s'est connecté", fait: etudiants.some((e) => e.derniere_connexion), aller: '/chef/etudiants' },
    { texte: 'Saisir les horaires des prochains cours', fait: horairesAVenir > 0, aller: '/chef/horaires' },
    { texte: 'Régler le Google Drive des replays', fait: drive, aller: '/chef/replays?onglet=reglages' },
    notificationsPossibles() && {
      texte: 'Activer les notifications sur cet appareil', fait: permission() === 'granted', aller: '/chef/messages',
    },
  ].filter(Boolean)

  const faites = etapes.filter((e) => e.fait).length
  if (faites === etapes.length) return null
  const pct = Math.round((faites / etapes.length) * 100)

  return (
    <section className="carte premiers-pas entree">
      <div className="pp-tete"><Icone nom="coche" /><strong>Premiers pas</strong><span>{pct} %</span></div>
      <div className="pp-barre"><b style={{ width: `${pct}%` }} /></div>
      {etapes.map((e) => (
        <button key={e.texte} className={`pp-etape ${e.fait ? 'fait' : ''}`} onClick={() => navigate(e.aller)}>
          <span className="pp-coche"><Icone nom="coche" taille={15} epais={3} /></span>
          <span className="pp-texte">{e.texte}</span>
          {!e.fait && <Icone nom="droite" taille={18} />}
        </button>
      ))}
    </section>
  )
}
