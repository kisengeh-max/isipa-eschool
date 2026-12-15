import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, appelerFonction } from '../../lib/supabase'
import { chargerPromotions, chargerEtudiants, chargerFilieres } from './donnees'
import { cleNom } from '../../lib/noms'
import { dateHeure, dateISO } from '../../lib/dates'
import { telechargerCSV } from '../../lib/csv'
import { lienWhatsApp } from '../../lib/whatsapp'
import Modale from '../../composants/Modale'
import Panneau from '../../composants/Panneau'
import Icone from '../../composants/Icone'
import ImportEtudiants from './ImportEtudiants'
import CodesGeneres from './CodesGeneres'

export default function Etudiants() {
  const [promos, setPromos] = useState([])
  const [filieres, setFilieres] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [onglet, setOnglet] = useState(1)
  const [filtreFiliere, setFiltreFiliere] = useState(0) // 0 = toutes, -1 = sans filière
  const [recherche, setRecherche] = useState('')
  const [voirDesactives, setVoirDesactives] = useState(true)
  const [importOuvert, setImportOuvert] = useState(false)
  const [ajout, setAjout] = useState(null)
  const [codes, setCodes] = useState(null) // { resultats, titre }
  const [selection, setSelection] = useState(null)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')

  const charger = useCallback(async () => {
    try {
      const [p, f, e] = await Promise.all([chargerPromotions(), chargerFilieres(), chargerEtudiants()])
      setPromos(p); setFilieres(f); setEtudiants(e)
    } catch {
      setErreur('Chargement impossible. Vérifiez la connexion.')
    }
  }, [])
  useEffect(() => { charger() }, [charger])

  const nomPromo = (id) => promos.find((p) => p.id === id)?.nom ?? `Promotion ${id}`
  const nomFiliere = (id) => filieres.find((f) => f.id === id)?.nom ?? 'Sans filière'
  const filieresPromo = filieres.filter((f) => f.promotion_id === onglet)
  const dePromo = etudiants.filter((e) => e.promotion_id === onglet)

  const liste = useMemo(() => {
    const r = cleNom(recherche).split(' ').filter(Boolean)
    return dePromo.filter((e) =>
      (filtreFiliere === 0 || (filtreFiliere === -1 ? !e.filiere_id : e.filiere_id === filtreFiliere)) &&
      (voirDesactives || e.actif) &&
      r.every((mot) => cleNom(e.nom_tel_que_fourni).includes(mot) || (e.whatsapp ?? '').includes(mot))
    )
  }, [dePromo, filtreFiliere, recherche, voirDesactives])

  function choisirOnglet(id) { setOnglet(id); setFiltreFiliere(0) }

  function exporterListe() {
    const titre = filtreFiliere > 0 ? nomFiliere(filtreFiliere) : nomPromo(onglet)
    telechargerCSV(`etudiants-${titre.replace(/\s+/g, '-')}-${dateISO()}.csv`,
      ['Nom', 'Promotion', 'Filière', 'WhatsApp', 'Email', 'Statut', 'Dernière connexion'],
      liste.map((e) => [e.nom_tel_que_fourni, nomPromo(e.promotion_id), nomFiliere(e.filiere_id), e.whatsapp ?? '', e.email ?? '',
        e.actif ? 'Actif' : 'Désactivé', e.derniere_connexion ? dateHeure(e.derniere_connexion) : 'Jamais']))
  }

  async function modifier(e, changements, texte) {
    const { error } = await supabase.from('etudiants').update(changements).eq('id', e.id)
    if (error) return setErreur('Modification impossible : ' + error.message)
    setMessage(texte)
    setSelection(null)
    charger()
  }

  async function basculerActif(e) {
    const action = e.actif ? 'Désactiver' : 'Réactiver'
    if (!window.confirm(`${action} ${e.nom_tel_que_fourni} ?` +
      (e.actif ? '\nIl/elle perdra immédiatement l\'accès aux horaires et au lien du cours.' : ''))) return
    modifier(e, { actif: !e.actif }, `${e.nom_tel_que_fourni} : ${e.actif ? 'désactivé(e)' : 'réactivé(e)'}.`)
  }

  async function action(e, nomAction) {
    const textes = {
      regenerer: `Générer un nouveau code pour ${e.nom_tel_que_fourni} ?\nL'ancien code ne fonctionnera plus et l'étudiant sera déconnecté.`,
      deconnecter: `Déconnecter ${e.nom_tel_que_fourni} de tous ses appareils ?`,
      supprimer: `SUPPRIMER définitivement ${e.nom_tel_que_fourni} et tout son historique ?\nPréférez « Désactiver » pour une sanction.`,
    }
    if (!window.confirm(textes[nomAction])) return
    setErreur('')
    const { data, erreur: err } = await appelerFonction('gerer-etudiant', { action: nomAction, etudiant_id: e.id })
    if (err) return setErreur(err)
    setSelection(null)
    if (nomAction === 'regenerer') {
      setCodes({ resultats: [{ nom: data.nom, whatsapp: data.whatsapp, email: e.email, code: data.code, filiere_id: e.filiere_id }], titre: nomFiliere(e.filiere_id) })
    } else {
      setMessage(nomAction === 'supprimer' ? 'Étudiant supprimé.' : 'Étudiant déconnecté.')
    }
    charger()
  }

  async function ajouterUn(ev) {
    ev.preventDefault()
    setErreur('')
    if (!ajout.nom.trim()) return setErreur('Le nom est obligatoire.')
    if (!ajout.filiere_id) return setErreur('Choisissez la filière.')
    const { data, erreur: err } = await appelerFonction('import-etudiants', {
      etudiants: [{ nom: ajout.nom, email: ajout.email, whatsapp: ajout.whatsapp, filiere_id: Number(ajout.filiere_id) }],
    })
    if (err) return setErreur(err)
    setAjout(null)
    setCodes({ resultats: data.resultats.map((r) => ({ ...r, filiere_id: Number(ajout.filiere_id) })), titre: nomFiliere(Number(ajout.filiere_id)) })
    charger()
  }

  const optionsFilieres = promos.map((p) => (
    <optgroup key={p.id} label={p.nom}>
      {filieres.filter((f) => f.promotion_id === p.id).map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
    </optgroup>
  ))
  const sansFiliere = dePromo.filter((e) => !e.filiere_id).length

  return (
    <>
      <div className="titre-vue">
        <div><h1>Étudiants</h1><p className="sous">{dePromo.length} étudiant(s) en {nomPromo(onglet)}</p></div>
        <div className="outils" style={{ margin: 0 }}>
          <button className="bouton bleu" onClick={() => setImportOuvert(true)}><Icone nom="importer" />Importer / compléter</button>
          <button className="bouton jaune" onClick={() => setAjout({ filiere_id: filtreFiliere > 0 ? filtreFiliere : '', nom: '', email: '', whatsapp: '' })}><Icone nom="plus" epais={2.4} />Ajouter</button>
          <button className="bouton" onClick={exporterListe} disabled={liste.length === 0}><Icone nom="exporter" />Exporter</button>
        </div>
      </div>

      <div className="onglets">
        {promos.map((p) => (
          <button key={p.id} className={onglet === p.id ? 'actif' : ''} onClick={() => choisirOnglet(p.id)}>
            {p.nom} ({etudiants.filter((e) => e.promotion_id === p.id).length})
          </button>
        ))}
      </div>

      <div className="puces">
        <button className={filtreFiliere === 0 ? 'actif' : ''} onClick={() => setFiltreFiliere(0)}>Toutes<span className="n">{dePromo.length}</span></button>
        {filieresPromo.map((f) => (
          <button key={f.id} className={filtreFiliere === f.id ? 'actif' : ''} onClick={() => setFiltreFiliere(f.id)}>
            {f.nom}<span className="n">{dePromo.filter((e) => e.filiere_id === f.id).length}</span>
          </button>
        ))}
        {sansFiliere > 0 && (
          <button className={filtreFiliere === -1 ? 'actif' : ''} onClick={() => setFiltreFiliere(-1)}>Sans filière<span className="n">{sansFiliere}</span></button>
        )}
      </div>

      <div className="outils">
        <div className="recherche"><Icone nom="recherche" /><input type="search" placeholder="Rechercher un nom ou un numéro" value={recherche} onChange={(e) => setRecherche(e.target.value)} /></div>
        <label className="case" style={{ margin: 0 }}>
          <input type="checkbox" checked={voirDesactives} onChange={(e) => setVoirDesactives(e.target.checked)} />
          Afficher les désactivés
        </label>
      </div>

      {erreur && <p className="erreur marge" role="alert">{erreur}</p>}
      {message && <p className="succes marge" role="status">{message}</p>}

      <div className="carte">
        {liste.length === 0 ? (
          <div className="vide">
            <Icone nom="etudiants" />
            <div>{filtreFiliere > 0 ? `La liste ${nomFiliere(filtreFiliere)} est vide pour l'instant.` : 'Aucun étudiant.'}</div>
            <p className="sous" style={{ marginTop: 6 }}>Utilisez « Importer / compléter » ou « Ajouter ».</p>
          </div>
        ) : (
          <table className="tableau adaptable cliquable">
            <thead><tr><th>Nom</th><th>Filière</th><th>WhatsApp</th><th>Email</th><th>Dernière connexion</th></tr></thead>
            <tbody>
              {liste.map((e) => (
                <tr key={e.id} className={e.actif ? '' : 'desactive'} onClick={() => setSelection(e)}>
                  <td className="nom">{e.nom_tel_que_fourni}</td>
                  <td>
                    <span className="pastille jaune">{nomFiliere(e.filiere_id)}</span>{' '}
                    {!e.actif && <span className="pastille rouge"><Icone nom="interdit" />Désactivé</span>}
                  </td>
                  <td className="masquable nowrap">{e.whatsapp || <span className="sous">—</span>}</td>
                  <td className="masquable">{e.email || <span className="sous">—</span>}</td>
                  <td><span className="sous">{e.derniere_connexion ? dateHeure(e.derniere_connexion) : 'Jamais connecté'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selection && (
        <Panneau titre={selection.nom_tel_que_fourni} onFermer={() => setSelection(null)}
          sousTitre={<span className="pastille jaune">{nomFiliere(selection.filiere_id)} · {nomPromo(selection.promotion_id)}</span>}>
          <dl className="fiche">
            <dt>WhatsApp</dt><dd>{selection.whatsapp || '—'}</dd>
            <dt>Email</dt><dd>{selection.email || '—'}</dd>
            <dt>Statut</dt><dd>{selection.actif ? 'Actif' : 'Désactivé'}</dd>
            <dt>Dernière connexion</dt><dd>{dateHeure(selection.derniere_connexion)}</dd>
          </dl>
          <label>Filière
            <select value={selection.filiere_id ?? ''} onChange={(ev) => modifier(selection, { filiere_id: Number(ev.target.value) }, `${selection.nom_tel_que_fourni} : filière modifiée.`)}>
              {!selection.filiere_id && <option value="">— Sans filière —</option>}
              {optionsFilieres}
            </select>
          </label>
          <div className="colonne-actions">
            {lienWhatsApp(selection.whatsapp, '') &&
              <a className="bouton vert gauche" href={lienWhatsApp(selection.whatsapp, `Bonjour ${selection.nom_tel_que_fourni},\n`)} target="_blank" rel="noreferrer"><Icone nom="message" />Écrire sur WhatsApp</a>}
            <button className="bouton gauche" onClick={() => action(selection, 'regenerer')}><Icone nom="cle" />Nouveau code (perdu ou volé)</button>
            <button className="bouton gauche" onClick={() => action(selection, 'deconnecter')}><Icone nom="alimentation" />Déconnecter de tous les appareils</button>
            <button className={`bouton gauche ${selection.actif ? 'alerte' : 'jaune'}`} onClick={() => basculerActif(selection)}>
              <Icone nom={selection.actif ? 'interdit' : 'coche'} />{selection.actif ? 'Désactiver (sanction, négligence)' : 'Réactiver'}
            </button>
            <button className="bouton gauche danger" onClick={() => action(selection, 'supprimer')}><Icone nom="corbeille" />Supprimer définitivement</button>
          </div>
        </Panneau>
      )}

      {ajout && (
        <Modale titre="Ajouter un étudiant" onFermer={() => setAjout(null)}>
          <form onSubmit={ajouterUn}>
            <label>Filière
              <select value={ajout.filiere_id} onChange={(e) => setAjout({ ...ajout, filiere_id: e.target.value })} required>
                <option value="">— Choisir —</option>
                {optionsFilieres}
              </select>
            </label>
            <label>Nom complet (tel qu'il figure sur la liste)
              <input value={ajout.nom} onChange={(e) => setAjout({ ...ajout, nom: e.target.value })} required />
            </label>
            <label>WhatsApp
              <input type="tel" value={ajout.whatsapp} placeholder="+243 8xx xxx xxx" onChange={(e) => setAjout({ ...ajout, whatsapp: e.target.value })} />
            </label>
            <label>Email
              <input type="email" value={ajout.email} onChange={(e) => setAjout({ ...ajout, email: e.target.value })} />
            </label>
            {erreur && <p className="erreur marge">{erreur}</p>}
            <button className="bouton jaune plein">Ajouter et générer le code</button>
          </form>
        </Modale>
      )}

      {importOuvert && (
        <ImportEtudiants
          filieres={filieres}
          promos={promos}
          existants={etudiants}
          onFermer={() => setImportOuvert(false)}
          onTermine={(resultats, { majOk, echecsMaj }) => {
            setImportOuvert(false)
            setMessage(`${majOk} étudiant(s) complété(s), ${resultats.filter((r) => r.code).length} créé(s).` +
              (echecsMaj.length ? ` Échec pour : ${echecsMaj.slice(0, 5).join(', ')}${echecsMaj.length > 5 ? '…' : ''}` : ''))
            if (resultats.length) setCodes({ resultats, titre: 'import' })
            charger()
          }}
        />
      )}

      {codes && (
        <CodesGeneres
          resultats={codes.resultats}
          nomPromotion={codes.titre}
          filieres={filieres}
          onFermer={() => setCodes(null)}
        />
      )}
    </>
  )
}
