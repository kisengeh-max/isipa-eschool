import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, appelerFonction } from '../../lib/supabase'
import { chargerPromotions, chargerFilieres, chargerEtudiants } from './donnees'
import { PALETTE, romain, couleurPromo, stylePromo } from '../../lib/promotions'
import Icone from '../../composants/Icone'
import { confirmer, notifier } from '../../composants/Dialogues'

const FORMAT_MEET = /^https:\/\/meet\.google\.com\/[A-Za-z0-9-]+$/

/**
 * Promotions (V1.6) : une tuile colorée par promotion (« PROMOTION I »), corbeille avec double sécurité,
 * lien Meet, filières en boutons (3 colonnes, ordre alphabétique) qui s'ouvrent sur la liste de leurs étudiants.
 */
export default function Promotions() {
  const navigate = useNavigate()
  const [promos, setPromos] = useState([])
  const [filieres, setFilieres] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [liens, setLiens] = useState({})
  const [nouvelles, setNouvelles] = useState({})
  const [erreur, setErreur] = useState('')

  const charger = useCallback(async () => {
    try {
      const [p, f, e] = await Promise.all([chargerPromotions(), chargerFilieres(), chargerEtudiants()])
      setPromos(p); setFilieres(f); setEtudiants(e)
    } catch {
      setErreur('Chargement impossible. Vérifiez la connexion.')
    }
  }, [])
  useEffect(() => { charger() }, [charger])

  async function enregistrerLien(p) {
    const lien = (liens[p.id] ?? p.lien_meet ?? '').trim().replace(/\?.*$/, '')
    if (lien && !FORMAT_MEET.test(lien)) return notifier('Le lien doit ressembler à https://meet.google.com/abc-defg-hij', 'erreur')
    const { error } = await supabase.from('promotions').update({ lien_meet: lien || null }).eq('id', p.id)
    if (error) return notifier('Enregistrement impossible : ' + error.message, 'erreur')
    notifier(`Lien Meet de la ${p.nom} enregistré.`)
    charger()
  }

  async function changerCouleur(p, couleur) {
    const { error } = await supabase.from('promotions').update({ couleur }).eq('id', p.id)
    if (error) return notifier('Changement impossible : ' + error.message, 'erreur')
    setPromos((ps) => ps.map((x) => (x.id === p.id ? { ...x, couleur } : x)))
  }

  async function supprimerPromo(p) {
    const n = etudiants.filter((e) => e.promotion_id === p.id).length
    const fils = filieres.filter((f) => f.promotion_id === p.id).length
    if (!await confirmer({
      titre: `Supprimer la ${p.nom} ?`,
      message: `Seront supprimés définitivement : ${fils} filière(s), ${n} étudiant(s) avec leurs comptes, et tous les horaires de cette promotion.`,
      bouton: 'Supprimer la promotion', danger: true, saisie: 'SUPPRIMER',
    })) return
    const { data, erreur: err } = await appelerFonction('gerer-etudiant', { action: 'promotion_supprimer', promotion_id: p.id })
    if (err) return notifier(err, 'erreur')
    notifier(`${p.nom} supprimée (${data.etudiants_supprimes} compte(s) supprimé(s)).`)
    charger()
  }

  async function ajouterPromo() {
    const id = Math.max(0, ...promos.map((p) => p.id)) + 1
    const ordre = Math.max(0, ...promos.map((p) => p.ordre)) + 1
    const nom = `Promotion ${romain(id)}`
    if (!await confirmer({ titre: 'Ajouter une promotion ?', message: `La « ${nom} » sera créée, sans filière ni lien Meet.`, bouton: 'Ajouter' })) return
    const { error } = await supabase.from('promotions').insert({ id, nom, ordre, couleur: PALETTE[(ordre - 1) % PALETTE.length] })
    if (error) return notifier('Ajout impossible : ' + error.message, 'erreur')
    notifier(`${nom} ajoutée.`)
    charger()
  }

  async function ajouterFiliere(e, p) {
    e.preventDefault()
    const nom = (nouvelles[p.id] ?? '').trim()
    if (!nom) return
    const ordre = Math.max(0, ...filieres.map((f) => f.ordre)) + 1
    const { error } = await supabase.from('filieres').insert({ promotion_id: p.id, code: nom, nom, ordre })
    if (error) return notifier(/duplicate|unique/i.test(error.message) ? 'Une filière porte déjà ce nom.' : 'Ajout impossible : ' + error.message, 'erreur')
    setNouvelles({ ...nouvelles, [p.id]: '' })
    notifier(`Filière « ${nom} » ajoutée.`)
    charger()
  }

  return (
    <>
      <div className="titre-vue">
        <div><h1>Promotions</h1><p className="sous">Lien Meet, couleur et filières de chaque promotion</p></div>
      </div>
      {erreur && <p className="erreur marge">{erreur}</p>}

      <div className="grille cascade" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
        {promos.map((p) => {
          const fils = filieres.filter((f) => f.promotion_id === p.id).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
          const lien = liens[p.id] ?? p.lien_meet ?? ''
          return (
            <section key={p.id} className="carte tuile-promo" style={stylePromo(p, promos)}>
              <header className="entete-promo">
                <h3>{p.nom.toUpperCase()}</h3>
                <button className="icone-bouton" onClick={() => supprimerPromo(p)} aria-label={`Supprimer la ${p.nom}`} title="Supprimer la promotion"><Icone nom="corbeille" /></button>
              </header>
              <div className="corps">
                <label style={{ marginBottom: 0 }}>Lien Google Meet
                  <input value={lien} placeholder="https://meet.google.com/abc-defg-hij" onChange={(e) => setLiens({ ...liens, [p.id]: e.target.value })} />
                </label>
                <div className="outils" style={{ marginBottom: 0 }}>
                  <button className="bouton jaune petit" onClick={() => enregistrerLien(p)} disabled={lien === (p.lien_meet ?? '')}>Enregistrer</button>
                  {p.lien_meet
                    ? <a href={p.lien_meet} target="_blank" rel="noreferrer" className="bouton petit"><Icone nom="externe" taille={16} />Tester le lien</a>
                    : <span className="pastille rouge"><Icone nom="lien" />Lien manquant</span>}
                </div>

                <div className="pastilles-couleur" aria-label="Couleur de la promotion">
                  {PALETTE.map((c) => (
                    <button key={c} style={{ background: c }} className={couleurPromo(p, promos) === c ? 'choisie' : ''} onClick={() => changerCouleur(p, c)} aria-label={`Couleur ${c}`} />
                  ))}
                </div>

                <h3 style={{ marginTop: 6 }}>Filières</h3>
                {fils.length === 0 && <p className="aide">Aucune filière pour l'instant.</p>}
                <div className="grille-filieres">
                  {fils.map((f) => (
                    <button key={f.id} className="bouton-filiere" onClick={() => navigate(`/chef/promotions/filiere/${f.id}`)}>
                      <strong>{f.nom}</strong>
                      <small>{(() => { const n = etudiants.filter((e) => e.filiere_id === f.id).length; return `${n} inscrit${n > 1 ? 's' : ''}` })()}</small>
                    </button>
                  ))}
                </div>
                <form className="ligne-champ" onSubmit={(e) => ajouterFiliere(e, p)}>
                  <input value={nouvelles[p.id] ?? ''} onChange={(e) => setNouvelles({ ...nouvelles, [p.id]: e.target.value })} placeholder="Nouvelle filière (ex. L1 DROIT)" />
                  <button className="bouton petit bleu"><Icone nom="plus" taille={16} epais={2.4} />Ajouter</button>
                </form>
              </div>
            </section>
          )
        })}
        <button className="ajout-promo" onClick={ajouterPromo}><Icone nom="plus" epais={2.4} />Ajouter une promotion</button>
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
