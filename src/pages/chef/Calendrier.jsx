import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { chargerFeries, ferieDuJour, estDimanche } from '../../lib/feries'
import { dateISO, dateLongue, heureCourte } from '../../lib/dates'
import { couleurPromo } from '../../lib/promotions'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'
import { confirmer, notifier } from '../../composants/Dialogues'

const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const deux = (n) => String(n).padStart(2, '0')

/**
 * Calendrier du mois : dimanches et jours fériés en rouge, points sous les jours qui ont des cours.
 * Toucher un jour : son nom s'il est férié, ses cours, et « Programmer un cours ce jour ».
 */
export default function Calendrier({ promos, onFermer, onProgrammer }) {
  const auj = dateISO()
  const [annee, setAnnee] = useState(Number(auj.slice(0, 4)))
  const [mois, setMois] = useState(Number(auj.slice(5, 7)) - 1)
  const [choisi, setChoisi] = useState(auj)
  const [feries, setFeries] = useState([])
  const [cours, setCours] = useState([])
  const [nouveau, setNouveau] = useState(null) // { date, nom, annuel }

  const debut = `${annee}-${deux(mois + 1)}-01`
  const fin = `${annee}-${deux(mois + 1)}-${deux(new Date(annee, mois + 1, 0).getDate())}`

  const charger = useCallback(async () => {
    try {
      const [f, { data: h }] = await Promise.all([
        chargerFeries(),
        supabase.from('horaires').select('id, date, heure_debut, heure_fin, intitule_cours, promotion_id').gte('date', debut).lte('date', fin).order('heure_debut'),
      ])
      setFeries(f); setCours(h ?? [])
    } catch {
      notifier('Chargement du calendrier impossible.', 'erreur')
    }
  }, [debut, fin])
  useEffect(() => { charger() }, [charger])

  const cases = useMemo(() => {
    const premier = new Date(annee, mois, 1)
    const decalage = (premier.getDay() + 6) % 7
    const liste = []
    for (let i = 0; i < 42; i++) {
      const d = new Date(annee, mois, 1 - decalage + i)
      liste.push(`${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`)
    }
    // retirer la dernière semaine si elle est entièrement hors du mois
    return liste.slice(35).every((iso) => Number(iso.slice(5, 7)) - 1 !== mois) ? liste.slice(0, 35) : liste
  }, [annee, mois])

  function changerMois(delta) {
    const d = new Date(annee, mois + delta, 1)
    setAnnee(d.getFullYear()); setMois(d.getMonth())
  }

  const ferieChoisi = ferieDuJour(choisi, feries)
  const coursChoisi = cours.filter((c) => c.date === choisi)
  const nomPromo = (id) => promos.find((p) => p.id === id)?.nom ?? ''

  async function ajouterFerie(ev) {
    ev.preventDefault()
    if (!nouveau.nom.trim() || !nouveau.date) return
    const date = nouveau.annuel ? `2000-${nouveau.date.slice(5)}` : nouveau.date
    const { error } = await supabase.from('jours_feries').insert({ date, nom: nouveau.nom.trim(), annuel: nouveau.annuel })
    if (error) return notifier('Ajout impossible : ' + error.message, 'erreur')
    notifier('Jour ajouté au calendrier.')
    setNouveau(null)
    charger()
  }

  async function retirerFerie(f) {
    if (!await confirmer({ titre: 'Retirer ce jour ?', message: `« ${f.nom} »${f.annuel ? ' sera retiré pour toutes les années.' : ' sera retiré du calendrier.'}`, bouton: 'Retirer', danger: true })) return
    const { error } = await supabase.from('jours_feries').delete().eq('id', f.id)
    if (error) return notifier('Suppression impossible : ' + error.message, 'erreur')
    charger()
  }

  return (
    <Modale titre="Calendrier" onFermer={onFermer} large>
      <div className="outils" style={{ justifyContent: 'space-between' }}>
        <button className="icone-bouton" onClick={() => changerMois(-1)} aria-label="Mois précédent"><Icone nom="gauche" epais={2.4} /></button>
        <strong style={{ fontSize: '1.15rem', fontWeight: 900 }}>{MOIS[mois]} {annee}</strong>
        <button className="icone-bouton" onClick={() => changerMois(1)} aria-label="Mois suivant"><Icone nom="droite" epais={2.4} /></button>
      </div>

      <div className="calendrier">
        {JOURS.map((j, i) => <div key={j} className={`tete-jour ${i === 6 ? 'dim' : ''}`}>{j}</div>)}
        {cases.map((iso) => {
          const ferie = ferieDuJour(iso, feries)
          const n = cours.filter((c) => c.date === iso).length
          const classes = ['case-jour',
            Number(iso.slice(5, 7)) - 1 !== mois && 'hors',
            (ferie || estDimanche(iso)) && 'rouge',
            ferie && 'ferie',
            iso === auj && 'aujourdhui',
            iso === choisi && 'choisi'].filter(Boolean).join(' ')
          return (
            <button key={iso} className={classes} onClick={() => setChoisi(iso)} title={ferie?.nom}>
              {Number(iso.slice(8))}
              {n > 0 && <span className="points">{Array.from({ length: Math.min(n, 3) }).map((_, i) => <i key={i} />)}</span>}
            </button>
          )
        })}
      </div>
      <div className="legende">
        <span><i style={{ background: 'var(--rouge)' }} />Dimanche ou jour férié</span>
        <span><i style={{ background: 'var(--bleu-vif)', borderRadius: '50%' }} />Cours programmé</span>
      </div>

      <div className="carte pad" style={{ marginTop: 16 }}>
        <h3 style={{ textTransform: 'capitalize' }}>{dateLongue(choisi)}</h3>
        {ferieChoisi && (
          <div className="jour-ferie-info">
            <Icone nom="calendrier" /><span style={{ flex: 1 }}>{ferieChoisi.nom}</span>
            <button className="bouton petit danger" onClick={() => retirerFerie(ferieChoisi)}>Retirer</button>
          </div>
        )}
        {!ferieChoisi && estDimanche(choisi) && <p className="erreur" style={{ margin: '8px 0' }}>Dimanche</p>}
        {coursChoisi.length === 0 && <p className="aide" style={{ margin: '8px 0' }}>Aucun cours ce jour.</p>}
        {coursChoisi.map((c) => (
          <div key={c.id} className="creneau" style={{ borderLeftColor: couleurPromo(promos.find((p) => p.id === c.promotion_id), promos) }}>
            <strong>{c.intitule_cours}</strong>
            <small>{heureCourte(c.heure_debut)} – {heureCourte(c.heure_fin)} · {nomPromo(c.promotion_id)}</small>
          </div>
        ))}
        <div className="outils" style={{ marginTop: 10, marginBottom: 0 }}>
          <button className="bouton jaune" onClick={() => onProgrammer(choisi)}><Icone nom="plus" epais={2.4} />Programmer un cours ce jour</button>
          {!ferieChoisi && <button className="bouton" onClick={() => setNouveau({ date: choisi, nom: '', annuel: false })}><Icone nom="calendrier" />Marquer comme jour férié ou spécial</button>}
        </div>
      </div>

      {nouveau && (
        <form className="carte pad" style={{ marginTop: 12 }} onSubmit={ajouterFerie}>
          <h3 className="marge">Jour férié ou spécial</h3>
          <div className="deux-colonnes">
            <label>Date<input type="date" value={nouveau.date} onChange={(e) => setNouveau({ ...nouveau, date: e.target.value })} required /></label>
            <label>Nom<input value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} placeholder="Ex. Vacances de Noël, Examens…" required /></label>
          </div>
          <label className="case"><input type="checkbox" checked={nouveau.annuel} onChange={(e) => setNouveau({ ...nouveau, annuel: e.target.checked })} />Chaque année à la même date</label>
          <div className="outils" style={{ marginBottom: 0 }}>
            <button className="bouton jaune">Ajouter</button>
            <button type="button" className="bouton" onClick={() => setNouveau(null)}>Annuler</button>
          </div>
        </form>
      )}
    </Modale>
  )
}
