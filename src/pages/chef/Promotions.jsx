import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { chargerPromotions, chargerFilieres } from './donnees'
import Filieres from './Filieres'

const FORMAT_MEET = /^https:\/\/meet\.google\.com\/[A-Za-z0-9-]+$/

export default function Promotions() {
  const [promos, setPromos] = useState([])
  const [filieres, setFilieres] = useState([])
  const chargerF = () => chargerFilieres().then(setFilieres).catch(() => {})
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    chargerPromotions().then(setPromos).catch(() => setErreur('Chargement impossible. Vérifiez la connexion.'))
    chargerF()
  }, [])

  const modifier = (id, champ, valeur) =>
    setPromos((ps) => ps.map((p) => (p.id === id ? { ...p, [champ]: valeur } : p)))

  async function enregistrer(p) {
    setMessage(''); setErreur('')
    const lien = (p.lien_meet || '').trim().replace(/\?.*$/, '')
    if (lien && !FORMAT_MEET.test(lien)) {
      return setErreur(`${p.nom} : le lien doit ressembler à https://meet.google.com/abc-defg-hij`)
    }
    if (!p.nom.trim()) return setErreur('Le nom de la promotion est obligatoire.')
    const { error } = await supabase.from('promotions')
      .update({ nom: p.nom.trim(), lien_meet: lien || null }).eq('id', p.id)
    if (error) return setErreur('Enregistrement impossible : ' + error.message)
    modifier(p.id, 'lien_meet', lien || null)
    setMessage(`${p.nom} enregistrée.`)
  }

  return (
    <>
      <h1>Promotions, filières et liens Meet</h1>
      <p className="aide">
        Un lien Meet <strong>permanent</strong> par promotion. Créez-le une fois dans Google Meet
        (ou Google Agenda, réunion récurrente) avec le compte Google de l'institut, puis collez-le ici.
        Seuls les étudiants connectés de la promotion le voient. En cas de fuite, créez un nouveau lien et remplacez-le ici.
      </p>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {message && <p className="succes" role="status">{message}</p>}
      <div className="grille">
        {promos.map((p) => (
          <div key={p.id} className="carte">
          <form onSubmit={(e) => { e.preventDefault(); enregistrer(p) }}>
            <label>Nom de la promotion
              <input value={p.nom} onChange={(e) => modifier(p.id, 'nom', e.target.value)} />
            </label>
            <label>Lien Google Meet
              <input value={p.lien_meet || ''} placeholder="https://meet.google.com/abc-defg-hij"
                onChange={(e) => modifier(p.id, 'lien_meet', e.target.value)} />
            </label>
            {p.lien_meet && <a href={p.lien_meet} target="_blank" rel="noreferrer" className="aide">Tester le lien ↗</a>}
            <button className="bouton principal">Enregistrer</button>
          </form>
          <Filieres promotion={p} filieres={filieres.filter((f) => f.promotion_id === p.id)} onChange={chargerF} />
          </div>
        ))}
      </div>
      <div className="carte aide">
        <strong>Réglages conseillés dans Meet</strong> (en tant qu'organisateur) : activer « Demander à rejoindre » pour les
        personnes extérieures. Pendant le cours, vous pouvez retirer un participant ou couper son micro depuis la liste des participants de Meet.
      </div>
    </>
  )
}
