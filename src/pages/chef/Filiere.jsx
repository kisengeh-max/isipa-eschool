import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, appelerFonction } from '../../lib/supabase'
import { chargerPromotions, chargerFilieres, chargerEtudiants } from './donnees'
import { stylePromo } from '../../lib/promotions'
import { statutCode, etatAcces } from '../../lib/envoi'
import { cleNom } from '../../lib/noms'
import { telechargerCSV } from '../../lib/csv'
import { dateISO } from '../../lib/dates'
import Icone from '../../composants/Icone'
import Modale from '../../composants/Modale'
import { confirmer, notifier } from '../../composants/Dialogues'
import FicheEtudiant from './FicheEtudiant'
import AjoutEtudiant from './AjoutEtudiant'
import EnvoiCodes from './EnvoiCodes'
import CodesGeneres from './CodesGeneres'

// Page d'une filière : ses étudiants, renommer, supprimer, ajouter, envoyer les codes
export default function Filiere() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [promos, setPromos] = useState([])
  const [filieres, setFilieres] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [recherche, setRecherche] = useState('')
  const [selection, setSelection] = useState(null)
  const [ajout, setAjout] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [codes, setCodes] = useState(null)
  const [renommer, setRenommer] = useState(null)
  const [charge, setCharge] = useState(false)

  const charger = useCallback(async () => {
    try {
      const [p, f, e] = await Promise.all([chargerPromotions(), chargerFilieres(), chargerEtudiants()])
      setPromos(p); setFilieres(f); setEtudiants(e)
    } catch {
      notifier('Chargement impossible. Vérifiez la connexion.', 'erreur')
    }
    setCharge(true)
  }, [])
  useEffect(() => { charger() }, [charger])

  const filiere = filieres.find((f) => f.id === Number(id))
  const promo = promos.find((p) => p.id === filiere?.promotion_id)
  const membres = useMemo(() => etudiants.filter((e) => e.filiere_id === Number(id))
    .sort((a, b) => a.nom_tel_que_fourni.localeCompare(b.nom_tel_que_fourni, 'fr')), [etudiants, id])
  const liste = useMemo(() => {
    const mots = cleNom(recherche).split(' ').filter(Boolean)
    return membres.filter((e) => mots.every((m) => cleNom(e.nom_tel_que_fourni).includes(m) || (e.whatsapp ?? '').includes(m)))
  }, [membres, recherche])

  // garder la fiche ouverte à jour après un rechargement
  useEffect(() => {
    if (selection) setSelection((s) => etudiants.find((e) => e.id === s.id) ?? null)
  }, [etudiants]) // eslint-disable-line react-hooks/exhaustive-deps

  if (charge && !filiere) {
    return <div className="carte vide"><Icone nom="promotion" /><div>Cette filière n'existe plus.</div>
      <button className="bouton" style={{ marginTop: 12 }} onClick={() => navigate('/chef/promotions')}>Retour aux promotions</button></div>
  }
  if (!filiere) return <p className="aide">Chargement…</p>

  async function enregistrerNom(ev) {
    ev.preventDefault()
    const nom = renommer.trim()
    if (!nom || nom === filiere.nom) return setRenommer(null)
    const { error } = await supabase.from('filieres').update({ nom }).eq('id', filiere.id)
    if (error) return notifier('Renommage impossible : ' + error.message, 'erreur')
    notifier(`Filière renommée en « ${nom} ».`)
    setRenommer(null)
    charger()
  }

  async function supprimer() {
    if (!await confirmer({
      titre: `Supprimer la filière ${filiere.nom} ?`,
      message: `Seront supprimés définitivement : la filière et ses ${membres.length} étudiant(s), avec leurs comptes.`,
      bouton: 'Supprimer la filière', danger: true, saisie: 'SUPPRIMER',
    })) return
    const { erreur } = await appelerFonction('gerer-etudiant', { action: 'filiere_supprimer', filiere_id: filiere.id })
    if (erreur) return notifier(erreur, 'erreur')
    notifier(`Filière ${filiere.nom} supprimée.`)
    navigate('/chef/promotions')
  }

  function exporter() {
    telechargerCSV(`${filiere.nom.replace(/\s+/g, '-')}-${dateISO()}.csv`, ['Nom', 'WhatsApp', 'Email', 'Code', 'Accès'],
      membres.map((e) => [e.nom_tel_que_fourni, e.whatsapp ?? '', e.email ?? '', statutCode(e).texte, etatAcces(e).texte]))
  }

  return (
    <div style={stylePromo(promo, promos)}>
      <header className="entete-filiere">
        <button className="icone-bouton" onClick={() => navigate('/chef/promotions')} aria-label="Retour aux promotions"><Icone nom="gauche" epais={2.4} /></button>
        <div style={{ minWidth: 0 }}>
          <h1>{filiere.nom}</h1>
          <p className="sous">{promo?.nom} · {membres.length} étudiant(s)</p>
        </div>
        <div className="droite">
          <button className="icone-bouton" onClick={() => setRenommer(filiere.nom)} aria-label="Renommer la filière" title="Renommer"><Icone nom="crayon" /></button>
          <button className="bouton petit" onClick={supprimer}><Icone nom="corbeille" taille={16} />Supprimer</button>
        </div>
      </header>

      <div className="outils">
        <button className="bouton jaune" onClick={() => setAjout(true)}><Icone nom="plus" epais={2.4} />Ajouter un étudiant</button>
        <button className="bouton vert" onClick={() => setEnvoi(true)} disabled={!membres.length}><Icone nom="message" />Envoyer les codes</button>
        <button className="bouton" onClick={exporter} disabled={!membres.length}><Icone nom="exporter" />Exporter</button>
      </div>
      <div className="outils">
        <div className="recherche"><Icone nom="recherche" /><input type="search" placeholder="Rechercher un nom ou un numéro" value={recherche} onChange={(e) => setRecherche(e.target.value)} /></div>
      </div>

      <div className="carte">
        {liste.length === 0 ? (
          <div className="vide"><Icone nom="etudiants" /><div>{membres.length ? 'Aucun résultat.' : `La liste ${filiere.nom} est vide pour l'instant.`}</div>
            {!membres.length && <p className="sous" style={{ marginTop: 6 }}>Ajoutez des étudiants ou importez une liste depuis la page Étudiants.</p>}</div>
        ) : (
          <table className="tableau adaptable cliquable">
            <thead><tr><th>Nom</th><th>Téléphone</th><th>Email</th><th>Code</th></tr></thead>
            <tbody>
              {liste.map((e) => {
                const s = statutCode(e)
                const a = etatAcces(e)
                return (
                  <tr key={e.id} className={a.bloque ? 'desactive' : ''} onClick={() => setSelection(e)}>
                    <td className="nom">{e.nom_tel_que_fourni}{a.bloque && <> <span className="pastille rouge"><Icone nom="interdit" />{a.texte}</span></>}</td>
                    <td className="nowrap">{e.whatsapp || <span className="sous">—</span>}</td>
                    <td>{e.email || <span className="sous">—</span>}</td>
                    <td><span className={`pastille ${s.classe}`}><Icone nom={s.icone} />{s.texte}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {renommer !== null && (
        <Modale titre="Renommer la filière" onFermer={() => setRenommer(null)}>
          <form onSubmit={enregistrerNom}>
            <label>Nouveau nom<input value={renommer} onChange={(e) => setRenommer(e.target.value)} autoFocus /></label>
            {filiere.code !== filiere.nom && <p className="aide marge">Dans les fichiers importés, elle reste aussi reconnue sous « {filiere.code} ».</p>}
            <button className="bouton jaune plein">Enregistrer</button>
          </form>
        </Modale>
      )}
      {selection && (
        <FicheEtudiant etudiant={selection} promos={promos} filieres={filieres} onFermer={() => setSelection(null)} onChange={charger}
          onNouveauCode={(r) => { setSelection(null); setCodes([r]) }} />
      )}
      {ajout && (
        <AjoutEtudiant promos={promos} filieres={filieres} filiereParDefaut={filiere.id} onFermer={() => setAjout(false)}
          onCree={(r) => { setAjout(false); setCodes(r); charger() }} />
      )}
      {envoi && <EnvoiCodes etudiants={membres} titre={filiere.nom} filieres={filieres} onFermer={() => setEnvoi(false)} onChange={charger} />}
      {codes && <CodesGeneres resultats={codes} nomPromotion={filiere.nom} filieres={filieres} onFermer={() => setCodes(null)} />}
    </div>
  )
}
