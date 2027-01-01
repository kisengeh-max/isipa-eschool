import { useCallback, useEffect, useMemo, useState } from 'react'
import { chargerPromotions, chargerEtudiants, chargerFilieres } from './donnees'
import { cleNom } from '../../lib/noms'
import { dateHeure, dateISO } from '../../lib/dates'
import { telechargerCSV } from '../../lib/csv'
import { stylePromo } from '../../lib/promotions'
import { statutCode, etatAcces } from '../../lib/envoi'
import Icone from '../../composants/Icone'
import { notifier } from '../../composants/Dialogues'
import ImportEtudiants from './ImportEtudiants'
import CodesGeneres from './CodesGeneres'
import FicheEtudiant from './FicheEtudiant'
import AjoutEtudiant from './AjoutEtudiant'
import EnvoiCodes from './EnvoiCodes'

export default function Etudiants() {
  const [promos, setPromos] = useState([])
  const [filieres, setFilieres] = useState([])
  const [etudiants, setEtudiants] = useState([])
  const [onglet, setOnglet] = useState(null)
  const [filtreFiliere, setFiltreFiliere] = useState(0) // 0 = toutes, -1 = sans filière
  const [recherche, setRecherche] = useState('')
  const [voirBloques, setVoirBloques] = useState(true)
  const [importOuvert, setImportOuvert] = useState(false)
  const [ajout, setAjout] = useState(false)
  const [codes, setCodes] = useState(null)
  const [envoi, setEnvoi] = useState(null) // liste d'étudiants à qui envoyer les codes
  const [selection, setSelection] = useState(null)

  const charger = useCallback(async () => {
    try {
      const [p, f, e] = await Promise.all([chargerPromotions(), chargerFilieres(), chargerEtudiants()])
      setPromos(p); setFilieres(f); setEtudiants(e)
      setOnglet((o) => (o && p.some((x) => x.id === o) ? o : p[0]?.id ?? null))
    } catch {
      notifier('Chargement impossible. Vérifiez la connexion.', 'erreur')
    }
  }, [])
  useEffect(() => { charger() }, [charger])
  useEffect(() => {
    if (selection) setSelection((s) => etudiants.find((e) => e.id === s.id) ?? null)
  }, [etudiants]) // eslint-disable-line react-hooks/exhaustive-deps

  const promo = promos.find((p) => p.id === onglet)
  const nomFiliere = (id) => filieres.find((f) => f.id === id)?.nom ?? 'Sans filière'
  const filieresPromo = filieres.filter((f) => f.promotion_id === onglet).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  const dePromo = etudiants.filter((e) => e.promotion_id === onglet)
  const sansFiliere = dePromo.filter((e) => !e.filiere_id).length

  const liste = useMemo(() => {
    const mots = cleNom(recherche).split(' ').filter(Boolean)
    return dePromo.filter((e) =>
      (filtreFiliere === 0 || (filtreFiliere === -1 ? !e.filiere_id : e.filiere_id === filtreFiliere)) &&
      (voirBloques || !etatAcces(e).bloque) &&
      mots.every((m) => cleNom(e.nom_tel_que_fourni).includes(m) || (e.whatsapp ?? '').includes(m))
    ).sort((a, b) => a.nom_tel_que_fourni.localeCompare(b.nom_tel_que_fourni, 'fr'))
  }, [dePromo, filtreFiliere, recherche, voirBloques])

  const titreListe = filtreFiliere > 0 ? nomFiliere(filtreFiliere) : promo?.nom ?? ''

  function exporterListe() {
    telechargerCSV(`etudiants-${titreListe.replace(/\s+/g, '-')}-${dateISO()}.csv`,
      ['Nom', 'Promotion', 'Filière', 'WhatsApp', 'Email', 'Code', 'Accès', 'Dernière connexion'],
      liste.map((e) => [e.nom_tel_que_fourni, promo?.nom ?? '', nomFiliere(e.filiere_id), e.whatsapp ?? '', e.email ?? '',
        statutCode(e).texte, etatAcces(e).texte, e.derniere_connexion ? dateHeure(e.derniere_connexion) : 'Jamais']))
  }

  return (
    <>
      <div className="titre-vue">
        <div><h1>Étudiants</h1><p className="sous">{dePromo.length} étudiant(s) en {promo?.nom ?? '…'}</p></div>
        <div className="outils" style={{ margin: 0 }}>
          <button className="bouton bleu" onClick={() => setImportOuvert(true)}><Icone nom="importer" />Importer / compléter</button>
          <button className="bouton jaune" onClick={() => setAjout(true)}><Icone nom="plus" epais={2.4} />Ajouter</button>
          <button className="bouton vert" onClick={() => setEnvoi(liste)} disabled={!liste.length}><Icone nom="message" />Envoyer les codes</button>
          <button className="bouton" onClick={exporterListe} disabled={!liste.length}><Icone nom="exporter" />Exporter</button>
        </div>
      </div>

      <div className="onglets">
        {promos.map((p) => (
          <button key={p.id} className={onglet === p.id ? 'actif' : ''} style={onglet === p.id ? { background: stylePromo(p, promos)['--promo'] } : undefined}
            onClick={() => { setOnglet(p.id); setFiltreFiliere(0) }}>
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
        {sansFiliere > 0 && <button className={filtreFiliere === -1 ? 'actif' : ''} onClick={() => setFiltreFiliere(-1)}>Sans filière<span className="n">{sansFiliere}</span></button>}
      </div>

      <div className="outils">
        <div className="recherche"><Icone nom="recherche" /><input type="search" placeholder="Rechercher un nom ou un numéro" value={recherche} onChange={(e) => setRecherche(e.target.value)} /></div>
        <label className="case" style={{ margin: 0 }}>
          <input type="checkbox" checked={voirBloques} onChange={(e) => setVoirBloques(e.target.checked)} />
          Afficher les étudiants bloqués
        </label>
      </div>

      <div className="carte">
        {liste.length === 0 ? (
          <div className="vide">
            <Icone nom="etudiants" />
            <div>{filtreFiliere > 0 ? `La liste ${nomFiliere(filtreFiliere)} est vide pour l'instant.` : 'Aucun étudiant.'}</div>
            <p className="sous" style={{ marginTop: 6 }}>Utilisez « Importer / compléter » ou « Ajouter ».</p>
          </div>
        ) : (
          <table className="tableau adaptable cliquable">
            <thead><tr><th>Nom</th><th>Filière</th><th>WhatsApp</th><th>Code</th><th>Dernière connexion</th></tr></thead>
            <tbody>
              {liste.map((e) => {
                const s = statutCode(e)
                const a = etatAcces(e)
                return (
                  <tr key={e.id} className={a.bloque ? 'desactive' : ''} onClick={() => setSelection(e)}>
                    <td className="nom">{e.nom_tel_que_fourni}</td>
                    <td>
                      <span className="pastille promo" style={stylePromo(promo, promos)}>{nomFiliere(e.filiere_id)}</span>{' '}
                      {a.bloque && <span className="pastille rouge"><Icone nom="interdit" />{a.texte}</span>}
                    </td>
                    <td className="masquable nowrap">{e.whatsapp || <span className="sous">—</span>}</td>
                    <td className="masquable"><span className={`pastille ${s.classe}`}><Icone nom={s.icone} />{s.texte}</span></td>
                    <td><span className="sous">{e.derniere_connexion ? `Dernière connexion : ${dateHeure(e.derniere_connexion)}` : 'Jamais connecté'}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {selection && (
        <FicheEtudiant etudiant={selection} promos={promos} filieres={filieres} onFermer={() => setSelection(null)} onChange={charger}
          onNouveauCode={(r) => { setSelection(null); setCodes(r ? [r] : null) }} />
      )}
      {ajout && (
        <AjoutEtudiant promos={promos} filieres={filieres} filiereParDefaut={filtreFiliere > 0 ? filtreFiliere : ''}
          onFermer={() => setAjout(false)} onCree={(r) => { setAjout(false); setCodes(r); charger() }} />
      )}
      {importOuvert && (
        <ImportEtudiants
          filieres={filieres}
          promos={promos}
          existants={etudiants}
          onFermer={() => setImportOuvert(false)}
          onTermine={(resultats, { majOk, echecsMaj }) => {
            setImportOuvert(false)
            notifier(`${majOk} étudiant(s) complété(s), ${resultats.filter((r) => r.code).length} créé(s).` +
              (echecsMaj.length ? ` Échec pour : ${echecsMaj.slice(0, 5).join(', ')}${echecsMaj.length > 5 ? '…' : ''}` : ''), echecsMaj.length ? 'erreur' : 'succes')
            if (resultats.length) setCodes(resultats)
            charger()
          }}
        />
      )}
      {codes && (
        <CodesGeneres resultats={codes} nomPromotion={titreListe} filieres={filieres} onFermer={() => setCodes(null)}
          onEnvoyerTous={codes.filter((r) => r.id).length > 1 ? () => {
            const ids = new Set(codes.map((r) => r.id))
            setCodes(null)
            setEnvoi(etudiants.filter((e) => ids.has(e.id)))
          } : null} />
      )}
      {envoi && <EnvoiCodes etudiants={envoi} titre={titreListe} filieres={filieres} onFermer={() => setEnvoi(null)} onChange={charger} />}
    </>
  )
}
