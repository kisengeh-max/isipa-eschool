import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import Icone from '../../composants/Icone'

// Filières (listes) d'une promotion : renommer, ajouter, supprimer (si vide)
export default function Filieres({ promotion, filieres, onChange }) {
  const [noms, setNoms] = useState({})
  const [nouvelle, setNouvelle] = useState('')
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')

  async function renommer(f) {
    setErreur(''); setMessage('')
    const nom = (noms[f.id] ?? f.nom).trim()
    if (!nom) return setErreur('Le nom ne peut pas être vide.')
    const { error } = await supabase.from('filieres').update({ nom }).eq('id', f.id)
    if (error) return setErreur('Renommage impossible : ' + error.message)
    setMessage(`« ${f.nom} » renommée en « ${nom} ».`)
    onChange()
  }

  async function ajouter(e) {
    e.preventDefault()
    setErreur(''); setMessage('')
    const nom = nouvelle.trim()
    if (!nom) return
    const ordre = Math.max(0, ...filieres.map((f) => f.ordre)) + 1
    const { error } = await supabase.from('filieres').insert({ promotion_id: promotion.id, code: nom, nom, ordre })
    if (error) return setErreur(/duplicate|unique/i.test(error.message) ? 'Une filière porte déjà ce nom.' : 'Ajout impossible : ' + error.message)
    setNouvelle('')
    setMessage(`Filière « ${nom} » ajoutée.`)
    onChange()
  }

  async function supprimer(f) {
    if (!window.confirm(`Supprimer la filière « ${f.nom} » ?`)) return
    setErreur(''); setMessage('')
    const { error } = await supabase.from('filieres').delete().eq('id', f.id)
    if (error) return setErreur(/foreign|violates/i.test(error.message)
      ? `Impossible : des étudiants sont encore dans « ${f.nom} ». Déplacez-les d'abord.` : 'Suppression impossible : ' + error.message)
    onChange()
  }

  return (
    <div style={{ borderTop: '1px solid var(--bord)', paddingTop: 12 }}>
      <h3 className="marge">Filières ({filieres.length})</h3>
      {filieres.length === 0 && <p className="aide marge">Aucune filière dans cette promotion.</p>}
      {filieres.map((f) => (
        <div key={f.id} style={{ marginBottom: 8 }}>
          <div className="ligne-champ">
            <input value={noms[f.id] ?? f.nom} onChange={(e) => setNoms({ ...noms, [f.id]: e.target.value })} aria-label={`Nom de ${f.nom}`} />
            <button type="button" className="bouton petit" onClick={() => renommer(f)} disabled={(noms[f.id] ?? f.nom) === f.nom}>Renommer</button>
            <button type="button" className="bouton petit danger" onClick={() => supprimer(f)} aria-label={`Supprimer ${f.nom}`}><Icone nom="corbeille" taille={16} /></button>
          </div>
          {f.code !== f.nom && <span className="aide">Reconnue aussi sous « {f.code} » dans les fichiers</span>}
        </div>
      ))}
      <form className="ligne-champ" onSubmit={ajouter}>
        <input value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} placeholder="Nouvelle filière (ex. L1 DROIT)" />
        <button className="bouton petit bleu"><Icone nom="plus" taille={16} epais={2.4} />Ajouter</button>
      </form>
      {erreur && <p className="erreur" style={{ marginTop: 8 }}>{erreur}</p>}
      {message && <p className="succes" style={{ marginTop: 8 }}>{message}</p>}
    </div>
  )
}
