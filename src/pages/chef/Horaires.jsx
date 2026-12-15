import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { chargerPromotions, chargerEtudiants } from './donnees'
import { dateISO, lundiDe, ajouterJours, dateLongue, heureCourte, dateHeure } from '../../lib/dates'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'

const VIDE = { promotion_id: 1, date: dateISO(), heure_debut: '08:00', heure_fin: '12:00', intitule_cours: '', enseignant: '' }

export default function Horaires() {
  const [promos, setPromos] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [lundi, setLundi] = useState(lundiDe(dateISO()))
  const [filtre, setFiltre] = useState(0) // 0 = toutes
  const [horaires, setHoraires] = useState([])
  const [clics, setClics] = useState([])
  const [formulaire, setFormulaire] = useState(null)
  const [detail, setDetail] = useState(null)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')

  const dimanche = ajouterJours(lundi, 6)

  const charger = useCallback(async () => {
    setErreur('')
    let req = supabase.from('horaires').select('*').gte('date', lundi).lte('date', dimanche)
      .order('date').order('heure_debut')
    if (filtre) req = req.eq('promotion_id', filtre)
    const { data, error } = await req
    if (error) return setErreur('Chargement impossible. Vérifiez la connexion.')
    setHoraires(data)
    if (data.length) {
      const { data: c } = await supabase.from('clics_rejoindre')
        .select('horaire_id, etudiant_id, horodatage').in('horaire_id', data.map((h) => h.id))
      setClics(c ?? [])
    } else setClics([])
  }, [lundi, dimanche, filtre])

  useEffect(() => {
    Promise.all([chargerPromotions(), chargerEtudiants()])
      .then(([p, e]) => { setPromos(p); setEtudiants(e) })
      .catch(() => setErreur('Chargement impossible. Vérifiez la connexion.'))
  }, [])
  useEffect(() => { charger() }, [charger])

  const nomPromo = (id) => promos.find((p) => p.id === id)?.nom ?? `Promotion ${id}`
  const actifsPromo = (id) => etudiants.filter((e) => e.promotion_id === id && e.actif)

  const clicsParCours = useMemo(() => {
    const m = {}
    for (const c of clics) (m[c.horaire_id] ||= new Map()).set(c.etudiant_id, c.horodatage)
    return m
  }, [clics])

  const jours = useMemo(() => {
    const g = {}
    for (let i = 0; i < 7; i++) g[ajouterJours(lundi, i)] = []
    for (const h of horaires) g[h.date]?.push(h)
    return Object.entries(g)
  }, [horaires, lundi])

  async function enregistrer(e) {
    e.preventDefault()
    setErreur('')
    const f = formulaire
    if (!f.intitule_cours.trim()) return setErreur("L'intitulé du cours est obligatoire.")
    if (f.heure_fin <= f.heure_debut) return setErreur("L'heure de fin doit être après l'heure de début.")
    const ligne = {
      promotion_id: Number(f.promotion_id), date: f.date, heure_debut: f.heure_debut, heure_fin: f.heure_fin,
      intitule_cours: f.intitule_cours.trim(), enseignant: f.enseignant?.trim() || null,
    }
    const { error } = f.id
      ? await supabase.from('horaires').update(ligne).eq('id', f.id)
      : await supabase.from('horaires').insert(ligne)
    if (error) return setErreur('Enregistrement impossible : ' + error.message)
    setFormulaire(null)
    setMessage('Horaire enregistré.')
    charger()
  }

  async function supprimer(h) {
    if (!window.confirm(`Supprimer le cours « ${h.intitule_cours} » du ${dateLongue(h.date)} ?`)) return
    const { error } = await supabase.from('horaires').delete().eq('id', h.id)
    if (error) return setErreur('Suppression impossible : ' + error.message)
    charger()
  }

  async function copierSemaine() {
    if (horaires.length === 0) return setErreur('Aucun horaire à copier cette semaine.')
    const cible = filtre ? nomPromo(filtre) : 'toutes les promotions'
    if (!window.confirm(`Copier les ${horaires.length} cours de cette semaine (${cible}) vers la semaine suivante ?`)) return
    const copies = horaires.map(({ promotion_id, date, heure_debut, heure_fin, intitule_cours, enseignant }) =>
      ({ promotion_id, date: ajouterJours(date, 7), heure_debut, heure_fin, intitule_cours, enseignant }))
    const { error } = await supabase.from('horaires').insert(copies)
    if (error) return setErreur('Copie impossible : ' + error.message)
    setMessage(`${copies.length} cours copiés vers la semaine du ${dateLongue(ajouterJours(lundi, 7))}.`)
    setLundi(ajouterJours(lundi, 7))
  }

  const aujourdhui = dateISO()
  const ordrePromo = (id) => Math.max(1, promos.findIndex((p) => p.id === id) + 1)

  return (
    <>
      <div className="titre-vue">
        <div><h1>Horaires</h1><p className="sous">Cours visibles par les étudiants de chaque promotion</p></div>
        <div className="outils" style={{ margin: 0 }}>
          <button className="bouton jaune" onClick={() => setFormulaire({ ...VIDE, promotion_id: filtre || 1, date: lundi <= aujourdhui && dimanche >= aujourdhui ? aujourdhui : lundi })}>
            <Icone nom="plus" epais={2.4} />Ajouter un cours
          </button>
          <button className="bouton" onClick={copierSemaine}><Icone nom="copier" />Copier vers la semaine suivante</button>
        </div>
      </div>

      <div className="outils">
        <div className="semaine">
          <button className="icone-bouton" onClick={() => setLundi(ajouterJours(lundi, -7))} aria-label="Semaine précédente"><Icone nom="gauche" epais={2.4} /></button>
          <strong>Semaine du {dateLongue(lundi)}</strong>
          <button className="icone-bouton" onClick={() => setLundi(ajouterJours(lundi, 7))} aria-label="Semaine suivante"><Icone nom="droite" epais={2.4} /></button>
          <button className="bouton lien" onClick={() => setLundi(lundiDe(aujourdhui))}>Cette semaine</button>
        </div>
        <select style={{ maxWidth: 260, marginLeft: 'auto' }} value={filtre} onChange={(e) => setFiltre(Number(e.target.value))}>
          <option value={0}>Toutes les promotions</option>
          {promos.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
      </div>

      {erreur && <p className="erreur marge" role="alert">{erreur}</p>}
      {message && <p className="succes marge" role="status">{message}</p>}

      <div className="jours cascade" key={lundi + filtre}>
        {jours.map(([date, cours]) => (
          <div key={date} className={`carte jour-col ${date === aujourdhui ? 'aujourdhui' : ''}`}>
            <h4>{date === aujourdhui ? "Aujourd'hui · " : ''}{dateLongue(date)}</h4>
            {cours.length === 0 && <p className="aide">Pas de cours</p>}
            {cours.map((h) => (
              <div key={h.id} className={`creneau p${ordrePromo(h.promotion_id)}`}>
                <strong>{h.intitule_cours}</strong>
                <small>{heureCourte(h.heure_debut)} – {heureCourte(h.heure_fin)} · {nomPromo(h.promotion_id)}{h.enseignant ? ` · ${h.enseignant}` : ''}</small>
                <div className="actions">
                  <button className="pastille jaune" style={{ border: 0, cursor: 'pointer' }} onClick={() => setDetail(h)}>
                    {clicsParCours[h.id]?.size ?? 0} / {actifsPromo(h.promotion_id).length} ont rejoint
                  </button>
                  <button className="bouton petit" aria-label="Modifier" title="Modifier" onClick={() => setFormulaire({ ...h, heure_debut: heureCourte(h.heure_debut), heure_fin: heureCourte(h.heure_fin), enseignant: h.enseignant ?? '' })}><Icone nom="crayon" taille={15} /></button>
                  <button className="bouton petit danger" onClick={() => supprimer(h)} aria-label="Supprimer"><Icone nom="corbeille" taille={15} /></button>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {formulaire && (
        <Modale titre={formulaire.id ? 'Modifier le cours' : 'Ajouter un cours'} onFermer={() => setFormulaire(null)}>
          <form onSubmit={enregistrer}>
            <label>Promotion
              <select value={formulaire.promotion_id} onChange={(e) => setFormulaire({ ...formulaire, promotion_id: e.target.value })}>
                {promos.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </label>
            <label>Date
              <input type="date" value={formulaire.date} onChange={(e) => setFormulaire({ ...formulaire, date: e.target.value })} required />
            </label>
            <div className="deux-colonnes">
              <label>Début
                <input type="time" value={formulaire.heure_debut} onChange={(e) => setFormulaire({ ...formulaire, heure_debut: e.target.value })} required />
              </label>
              <label>Fin
                <input type="time" value={formulaire.heure_fin} onChange={(e) => setFormulaire({ ...formulaire, heure_fin: e.target.value })} required />
              </label>
            </div>
            <label>Intitulé du cours
              <input value={formulaire.intitule_cours} onChange={(e) => setFormulaire({ ...formulaire, intitule_cours: e.target.value })} required />
            </label>
            <label>Enseignant (facultatif)
              <input value={formulaire.enseignant} onChange={(e) => setFormulaire({ ...formulaire, enseignant: e.target.value })} />
            </label>
            {erreur && <p className="erreur marge">{erreur}</p>}
            <button className="bouton jaune plein">Enregistrer</button>
          </form>
        </Modale>
      )}

      {detail && (
        <Modale titre={`${detail.intitule_cours} — ${dateLongue(detail.date)}`} onFermer={() => setDetail(null)} large>
          {(() => {
            const vus = clicsParCours[detail.id] ?? new Map()
            const liste = actifsPromo(detail.promotion_id)
            const ont = liste.filter((e) => vus.has(e.id))
            const pas = liste.filter((e) => !vus.has(e.id))
            return (
              <div className="deux-colonnes">
                <div>
                  <h3 className="marge">Ont cliqué sur « Rejoindre » ({ont.length})</h3>
                  <ul className="liste-simple">
                    {ont.map((e) => <li key={e.id}>{e.nom_tel_que_fourni} <span className="aide">{dateHeure(vus.get(e.id))}</span></li>)}
                  </ul>
                </div>
                <div>
                  <h3 className="marge">N'ont pas cliqué ({pas.length})</h3>
                  <ul className="liste-simple">
                    {pas.map((e) => <li key={e.id}>{e.nom_tel_que_fourni}</li>)}
                  </ul>
                </div>
              </div>
            )
          })()}
          <p className="aide">Indication seulement : le suivi réel des présences (codes de présence) arrive en V3.</p>
        </Modale>
      )}
    </>
  )
}
