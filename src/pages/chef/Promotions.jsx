import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { chargerPromotions, chargerFilieres } from './donnees'
import Filieres from './Filieres'
import Icone from '../../composants/Icone'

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
      <div className="titre-vue">
        <div><h1>Promotions et filières</h1><p className="sous">Un lien Meet permanent par promotion · noms des filières modifiables</p></div>
      </div>
      {erreur && <p className="erreur marge" role="alert">{erreur}</p>}
      {message && <p className="succes marge" role="status">{message}</p>}

      <div className="grille cascade">
        {promos.map((p) => (
          <div key={p.id} className="carte promo">
            <form onSubmit={(e) => { e.preventDefault(); enregistrer(p) }}>
              <label>Nom de la promotion
                <input value={p.nom} onChange={(e) => modifier(p.id, 'nom', e.target.value)} />
              </label>
              <label>Lien Google Meet
                <input value={p.lien_meet || ''} placeholder="https://meet.google.com/abc-defg-hij" onChange={(e) => modifier(p.id, 'lien_meet', e.target.value)} />
              </label>
              <div className="outils" style={{ marginBottom: 0 }}>
                <button className="bouton jaune petit">Enregistrer</button>
                {p.lien_meet && <a href={p.lien_meet} target="_blank" rel="noreferrer" className="bouton petit"><Icone nom="externe" taille={16} />Tester le lien</a>}
                {!p.lien_meet && <span className="pastille rouge"><Icone nom="lien" />Lien manquant</span>}
              </div>
            </form>
            <Filieres promotion={p} filieres={filieres.filter((f) => f.promotion_id === p.id)} onChange={chargerF} />
          </div>
        ))}
      </div>

      <div className="carte pad" style={{ marginTop: 18 }}>
        <h3 className="marge">Conseils pour les liens Meet</h3>
        <p className="aide">
          Créez chaque lien une seule fois dans Google Meet (« Créer une réunion pour plus tard ») avec le compte Google de l'institut.
          Activez « Demander à rejoindre » pour les personnes extérieures. Pendant le cours, l'organisateur peut retirer un participant
          ou couper son micro depuis la liste des participants de Meet. En cas de fuite, créez un nouveau lien et remplacez-le ici.
        </p>
      </div>
    </>
  )
}
