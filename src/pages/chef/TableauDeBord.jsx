import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { chargerPromotions, chargerEtudiants, chargerFilieres } from './donnees'
import { dateISO, dateLongue, heureCourte, moment } from '../../lib/dates'
import Icone from '../../composants/Icone'
import { couleurPromo } from '../../lib/promotions'
import { nombreNonLusChef } from '../../lib/messagerie'
import PremiersPas from './PremiersPas'
import { CarteAide } from '../../composants/AssistanceVideo'

export default function TableauDeBord() {
  const navigate = useNavigate()
  const [promos, setPromos] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [filieres, setFilieres] = useState([])
  const [cours, setCours] = useState([])
  const [clics, setClics] = useState({})
  const [erreur, setErreur] = useState('')
  const [raccourcis, setRaccourcis] = useState(null)
  const aujourdhui = dateISO()
  const maintenant = new Date()

  useEffect(() => {
    (async () => {
      try {
        const [p, e, f] = await Promise.all([chargerPromotions(), chargerEtudiants(), chargerFilieres()])
        setPromos(p); setEtudiants(e); setFilieres(f)
        const { data: h, error } = await supabase.from('horaires').select('*').eq('date', aujourdhui).order('heure_debut')
        if (error) throw error
        setCours(h)
        if (h.length) {
          const { data: c } = await supabase.from('clics_rejoindre').select('horaire_id, etudiant_id').in('horaire_id', h.map((x) => x.id))
          const compte = {}
          for (const x of c ?? []) (compte[x.horaire_id] ||= new Set()).add(x.etudiant_id)
          setClics(Object.fromEntries(Object.entries(compte).map(([k, v]) => [k, v.size])))
        }
      } catch {
        setErreur('Chargement impossible. Vérifiez la connexion.')
      }
    })()
  }, [aujourdhui])

  // V2 / V3 : messages non lus et replays (n'empêche pas le reste de s'afficher en cas d'échec)
  useEffect(() => {
    (async () => {
      try {
        const [nonLus, { data: r }] = await Promise.all([
          nombreNonLusChef(),
          supabase.from('replays').select('expire_le, prolonge_jusqu, masque'),
        ])
        const maintenant = Date.now()
        const fin = (x) => Date.parse(x.prolonge_jusqu && x.prolonge_jusqu > x.expire_le ? x.prolonge_jusqu : x.expire_le)
        setRaccourcis({
          nonLus,
          visibles: (r ?? []).filter((x) => !x.masque && fin(x) >= maintenant).length,
          aEffacer: (r ?? []).filter((x) => fin(x) < maintenant).length,
        })
      } catch { /* mise à jour SQL V2 pas encore faite, ou hors ligne */ }
    })()
  }, [])

  const stats = (id) => {
    const liste = etudiants.filter((e) => e.promotion_id === id)
    return {
      actifs: liste.filter((e) => e.actif).length,
      desactives: liste.filter((e) => !e.actif).length,
      jamais: liste.filter((e) => e.actif && !e.derniere_connexion).length,
    }
  }
  const nomPromo = (id) => promos.find((p) => p.id === id)?.nom ?? ''

  return (
    <>
      <div className="titre-vue">
        <div>
          <h1>Tableau de bord</h1>
          <p className="sous">{dateLongue(aujourdhui).replace(/^./, (c) => c.toUpperCase())} · {cours.length} cours aujourd'hui</p>
        </div>
      </div>
      {erreur && <p className="erreur marge">{erreur}</p>}

      <PremiersPas promos={promos} etudiants={etudiants} />

      {raccourcis && (
        <div className="raccourcis cascade">
          <button className="carte raccourci" onClick={() => navigate('/chef/messages')}>
            <span className="r-icone bleu"><Icone nom="bulle" /></span>
            <span><strong>{raccourcis.nonLus}</strong><small>message{raccourcis.nonLus > 1 ? 's' : ''} non lu{raccourcis.nonLus > 1 ? 's' : ''}</small></span>
          </button>
          <button className="carte raccourci" onClick={() => navigate('/chef/replays?onglet=liste')}>
            <span className="r-icone or"><Icone nom="casque" /></span>
            <span><strong>{raccourcis.visibles}</strong><small>replay{raccourcis.visibles > 1 ? 's' : ''} visible{raccourcis.visibles > 1 ? 's' : ''}</small></span>
          </button>
          <button className="carte raccourci" onClick={() => navigate('/chef/replays')}>
            <span className="r-icone rouge"><Icone nom="micro" /></span>
            <span><strong>Enregistrer</strong><small>{raccourcis.aEffacer ? `${raccourcis.aEffacer} à effacer du Drive` : 'un cours en salle'}</small></span>
          </button>
        </div>
      )}

      <div className="grille cascade">
        {promos.map((p) => {
          const s = stats(p.id)
          const fils = filieres.filter((f) => f.promotion_id === p.id)
          const effectifs = fils.map((f) => etudiants.filter((e) => e.filiere_id === f.id && e.actif).length)
          const max = Math.max(1, ...effectifs)
          return (
            <div key={p.id} className="carte stat-promo" style={{ borderTop: `5px solid ${couleurPromo(p, promos)}` }}>
              <div className="tete">
                <h3>{p.nom}</h3>
                <span className={`pastille ${fils.length ? 'verte' : 'grise'}`}>{fils.length} filière{fils.length > 1 ? 's' : ''}</span>
              </div>
              <div className="chiffres">
                <div><strong>{s.actifs}</strong><small>actifs</small></div>
                <div><strong>{s.desactives}</strong><small>désactivés</small></div>
                <div><strong>{s.jamais}</strong><small>jamais connectés</small></div>
              </div>
              {fils.length > 0 ? (
                <div className="barres">
                  {fils.map((f, i) => (
                    <div key={f.id} className="barre-f">
                      <span>{f.nom}</span>
                      <div className="piste"><div className="rempli" style={{ width: `${(effectifs[i] / max) * 100}%` }} /></div>
                      <span>{effectifs[i]}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="sous">Aucune filière pour l'instant.</p>}
              {!p.lien_meet && (
                <div className="alerte-meet"><Icone nom="lien" />Lien Meet manquant<Link to="/chef/promotions">Ajouter</Link></div>
              )}
            </div>
          )
        })}
      </div>

      <h2>Cours d'aujourd'hui</h2>
      {cours.length === 0 && (
        <div className="carte vide"><Icone nom="calendrier" /><div>Aucun cours aujourd'hui.</div>
          <button className="bouton jaune" style={{ marginTop: 12 }} onClick={() => navigate('/chef/horaires')}><Icone nom="plus" epais={2.4} />Gérer les horaires</button>
        </div>
      )}
      <div className="cascade">
        {cours.map((h) => {
          const enCours = maintenant >= moment(h.date, h.heure_debut) && maintenant <= moment(h.date, h.heure_fin)
          const fini = maintenant > moment(h.date, h.heure_fin)
          const total = stats(h.promotion_id).actifs
          const ont = clics[h.id] ?? 0
          return (
            <div key={h.id} className={`carte cours-jour ${enCours ? 'en-cours' : ''}`} onClick={() => navigate('/chef/horaires')}>
              <div className="heure"><strong>{heureCourte(h.heure_debut)}</strong><small>{heureCourte(h.heure_fin)}</small></div>
              <div>
                <div className="titre">{h.intitule_cours}</div>
                <span className="sous">{nomPromo(h.promotion_id)}{h.enseignant ? ` · ${h.enseignant}` : ''}</span>{' '}
                {enCours && <span className="pastille verte">En cours</span>}
                {fini && <span className="pastille grise">Terminé</span>}
                {!enCours && !fini && <span className="pastille jaune">À venir</span>}
              </div>
              <div className="presence">
                <strong>{ont} / {total}</strong> <span className="sous">ont rejoint</span>
                <div className="piste"><div className="rempli or" style={{ width: `${total ? (ont / total) * 100 : 0}%` }} /></div>
              </div>
            </div>
          )
        })}
      </div>
      {cours.length > 0 && <p className="aide" style={{ marginTop: 6 }}>« Ont rejoint » = étudiants ayant appuyé sur « Rejoindre le cours ». </p>}
      <CarteAide role="chef" onOuvrir={() => navigate('/chef/aide')} />
    </>
  )
}
