import { useState } from 'react'
import { appelerFonction } from '../../lib/supabase'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'

// Ajout d'un étudiant (code généré automatiquement)
export default function AjoutEtudiant({ promos, filieres, filiereParDefaut = '', onFermer, onCree }) {
  const [f, setF] = useState({ filiere_id: filiereParDefaut, nom: '', whatsapp: '', email: '' })
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function ajouter(ev) {
    ev.preventDefault()
    setErreur('')
    if (!f.nom.trim()) return setErreur('Le nom est obligatoire.')
    if (!f.filiere_id) return setErreur('Choisissez la filière.')
    setEnvoi(true)
    const { data, erreur: err } = await appelerFonction('import-etudiants', {
      etudiants: [{ nom: f.nom, email: f.email, whatsapp: f.whatsapp, filiere_id: Number(f.filiere_id) }],
    })
    setEnvoi(false)
    if (err) return setErreur(err)
    onCree(data.resultats.map((r) => ({ ...r, filiere_id: Number(f.filiere_id) })))
  }

  return (
    <Modale titre="Ajouter un étudiant" onFermer={onFermer}>
      <form onSubmit={ajouter}>
        <label>Filière
          <select value={f.filiere_id} onChange={(e) => setF({ ...f, filiere_id: e.target.value })} required>
            <option value="">— Choisir —</option>
            {promos.map((p) => (
              <optgroup key={p.id} label={p.nom}>
                {filieres.filter((x) => x.promotion_id === p.id).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label>Nom complet (tel qu'il figure sur la liste)
          <input value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required />
        </label>
        <div className="deux-colonnes">
          <label>WhatsApp / téléphone<input type="tel" value={f.whatsapp} placeholder="+243 8xx xxx xxx" onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></label>
          <label>Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        </div>
        {erreur && <p className="erreur marge">{erreur}</p>}
        <button className="bouton jaune plein" disabled={envoi}><Icone nom="plus" epais={2.4} />{envoi ? 'Création…' : 'Ajouter et générer le code'}</button>
      </form>
    </Modale>
  )
}
