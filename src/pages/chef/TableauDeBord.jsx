import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { chargerPromotions, chargerEtudiants, chargerFilieres } from './donnees'
import { dateISO, dateLongue, heureCourte } from '../../lib/dates'

export default function TableauDeBord() {
  const [promos, setPromos] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [filieres, setFilieres] = useState([])
  const [cours, setCours] = useState([])
  const [clics, setClics] = useState({})
  const [erreur, setErreur] = useState('')
  const aujourdhui = dateISO()

  useEffect(() => {
    (async () => {
      try {
        const [p, e, f] = await Promise.all([chargerPromotions(), chargerEtudiants(), chargerFilieres()])
        setPromos(p); setEtudiants(e); setFilieres(f)
        const { data: h, error } = await supabase.from('horaires').select('*')
          .eq('date', aujourdhui).order('heure_debut')
        if (error) throw error
        setCours(h)
        if (h.length) {
          const { data: c } = await supabase.from('clics_rejoindre').select('horaire_id, etudiant_id')
            .in('horaire_id', h.map((x) => x.id))
          const compte = {}
          for (const x of c ?? []) (compte[x.horaire_id] ||= new Set()).add(x.etudiant_id)
          setClics(Object.fromEntries(Object.entries(compte).map(([k, v]) => [k, v.size])))
        }
      } catch {
        setErreur('Chargement impossible. Vérifiez la connexion.')
      }
    })()
  }, [aujourdhui])

  const stats = (id) => {
    const liste = etudiants.filter((e) => e.promotion_id === id)
    return {
      total: liste.length,
      actifs: liste.filter((e) => e.actif).length,
      jamais: liste.filter((e) => e.actif && !e.derniere_connexion).length,
    }
  }
  const nomPromo = (id) => promos.find((p) => p.id === id)?.nom ?? ''

  return (
    <>
      <h1>Tableau de bord</h1>
      {erreur && <p className="erreur">{erreur}</p>}

      <div className="grille">
        {promos.map((p) => {
          const s = stats(p.id)
          return (
            <div key={p.id} className="carte">
              <h2>{p.nom}</h2>
              <p className="chiffre">{s.actifs}<span> étudiants actifs</span></p>
              <p className="aide">{s.total - s.actifs} désactivé(s) · {s.jamais} jamais connecté(s)</p>
              {filieres.some((f) => f.promotion_id === p.id) && (
                <p className="aide">
                  {filieres.filter((f) => f.promotion_id === p.id)
                    .map((f) => `${f.nom} : ${etudiants.filter((e) => e.filiere_id === f.id && e.actif).length}`).join(' · ')}
                </p>
              )}
              {!p.lien_meet && <p className="erreur">⚠ Lien Meet manquant — <Link to="/chef/promotions">ajouter</Link></p>}
            </div>
          )
        })}
      </div>

      <h2>Cours d'aujourd'hui — {dateLongue(aujourdhui)}</h2>
      {cours.length === 0 && <div className="carte vide">Aucun cours aujourd'hui. <Link to="/chef/horaires">Gérer les horaires</Link></div>}
      {cours.map((h) => (
        <div key={h.id} className="carte ligne-cours">
          <div>
            <strong>{heureCourte(h.heure_debut)} – {heureCourte(h.heure_fin)}</strong> · {h.intitule_cours}
            <p className="aide">{nomPromo(h.promotion_id)}{h.enseignant ? ` · ${h.enseignant}` : ''}</p>
          </div>
          <span className="pastille">{clics[h.id] ?? 0} / {stats(h.promotion_id).actifs} ont rejoint</span>
        </div>
      ))}
      <p className="aide">« Ont rejoint » = étudiants ayant cliqué sur « Rejoindre le cours ». Le suivi complet des présences arrive en V3.</p>
    </>
  )
}
