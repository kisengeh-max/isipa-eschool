import { useMemo, useState } from 'react'
import Modale from '../../composants/Modale'
import { appelerFonction } from '../../lib/supabase'
import { cleNom, nettoyerNom } from '../../lib/noms'

const PAR_ENVOI = 50

// Devine le rôle d'une colonne à partir de son titre
function deviner(titre) {
  const t = cleNom(titre)
  if (/mail|courriel/.test(t)) return 'email'
  if (/whats|tel|phone|numero|contact|gsm/.test(t)) return 'whatsapp'
  if (/nom|prenom|postnom|name|etudiant/.test(t)) return 'nom'
  return 'ignorer'
}

/**
 * Import de la liste TELLE QUE FOURNIE (Excel ou CSV).
 * Le nom peut être réparti sur plusieurs colonnes (nom, postnom, prénom) : elles sont réunies dans l'ordre.
 */
export default function ImportEtudiants({ promos, existants, onFermer, onTermine }) {
  const [promotionId, setPromotionId] = useState(promos[0]?.id ?? 1)
  const [lignesBrutes, setLignesBrutes] = useState([])
  const [avecTitres, setAvecTitres] = useState(true)
  const [roles, setRoles] = useState([])
  const [ignorerDoublons, setIgnorerDoublons] = useState(true)
  const [erreur, setErreur] = useState('')
  const [progression, setProgression] = useState(null)

  async function lireFichier(e) {
    setErreur('')
    const fichier = e.target.files?.[0]
    if (!fichier) return
    try {
      const XLSX = await import('xlsx')
      const classeur = XLSX.read(await fichier.arrayBuffer(), { type: 'array' })
      const feuille = classeur.Sheets[classeur.SheetNames[0]]
      const lignes = XLSX.utils.sheet_to_json(feuille, { header: 1, defval: '', raw: false })
        .filter((l) => l.some((c) => String(c).trim() !== ''))
      if (lignes.length === 0) return setErreur('Le fichier est vide.')
      const nbCol = Math.max(...lignes.map((l) => l.length))
      const normalisees = lignes.map((l) => Array.from({ length: nbCol }, (_, i) => String(l[i] ?? '').trim()))
      setLignesBrutes(normalisees)
      const devines = normalisees[0].map(deviner)
      if (!devines.includes('nom')) devines[0] = 'nom'
      setRoles(devines)
    } catch {
      setErreur('Fichier illisible. Utilisez un fichier Excel (.xlsx, .xls) ou CSV.')
    }
  }

  const titres = avecTitres ? lignesBrutes[0] ?? [] : (lignesBrutes[0] ?? []).map((_, i) => `Colonne ${i + 1}`)
  const donnees = avecTitres ? lignesBrutes.slice(1) : lignesBrutes

  const etudiants = useMemo(() => {
    const iEmail = roles.indexOf('email')
    const iWa = roles.indexOf('whatsapp')
    return donnees.map((l) => ({
      nom: nettoyerNom(l.filter((_, i) => roles[i] === 'nom').filter(Boolean).join(' ')),
      email: iEmail >= 0 ? l[iEmail] : '',
      whatsapp: iWa >= 0 ? l[iWa] : '',
    })).filter((x) => x.nom)
  }, [donnees, roles])

  const dejaLa = useMemo(() => new Set(
    existants.filter((e) => e.promotion_id === Number(promotionId)).map((e) => cleNom(e.nom_tel_que_fourni))
  ), [existants, promotionId])

  const doublons = etudiants.filter((x) => dejaLa.has(cleNom(x.nom)))
  const aImporter = ignorerDoublons ? etudiants.filter((x) => !dejaLa.has(cleNom(x.nom))) : etudiants

  async function importer() {
    setErreur('')
    if (aImporter.length === 0) return setErreur('Aucun étudiant à importer.')
    if (!window.confirm(`Importer ${aImporter.length} étudiant(s) dans ${promos.find((p) => p.id === Number(promotionId))?.nom} ?`)) return
    const resultats = []
    for (let i = 0; i < aImporter.length; i += PAR_ENVOI) {
      setProgression({ fait: i, total: aImporter.length })
      const paquet = aImporter.slice(i, i + PAR_ENVOI)
      const { data, erreur: err } = await appelerFonction('import-etudiants', {
        promotion_id: Number(promotionId), etudiants: paquet,
      })
      if (err) {
        resultats.push(...paquet.map((p) => ({ ...p, erreur: err })))
      } else {
        resultats.push(...data.resultats)
      }
    }
    setProgression(null)
    onTermine(resultats, Number(promotionId))
  }

  return (
    <Modale titre="Importer une liste d'étudiants" onFermer={progression ? null : onFermer} large>
      <label>Promotion
        <select value={promotionId} onChange={(e) => setPromotionId(e.target.value)}>
          {promos.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
      </label>
      <label>Fichier Excel ou CSV
        <input type="file" accept=".xlsx,.xls,.csv,.ods" onChange={lireFichier} />
      </label>
      <p className="aide">Seule la première feuille est lue. La liste est enregistrée telle quelle : aucun nom n'est modifié.</p>

      {lignesBrutes.length > 0 && (
        <>
          <label className="case">
            <input type="checkbox" checked={avecTitres} onChange={(e) => setAvecTitres(e.target.checked)} />
            La première ligne contient les titres des colonnes
          </label>

          <h3>Rôle de chaque colonne</h3>
          <p className="aide">Si le nom est sur plusieurs colonnes (nom, postnom, prénom), marquez-les toutes « Partie du nom ».</p>
          <div className="colonnes-import">
            {titres.map((t, i) => (
              <label key={i}>{t || `Colonne ${i + 1}`}
                <select value={roles[i]} onChange={(e) => setRoles(roles.map((r, j) => (j === i ? e.target.value : r)))}>
                  <option value="nom">Partie du nom</option>
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="ignorer">Ignorer</option>
                </select>
              </label>
            ))}
          </div>

          <h3>Aperçu ({etudiants.length} étudiants)</h3>
          <table className="tableau">
            <thead><tr><th>Nom</th><th>WhatsApp</th><th>Email</th></tr></thead>
            <tbody>
              {etudiants.slice(0, 8).map((x, i) => (
                <tr key={i} className={dejaLa.has(cleNom(x.nom)) ? 'doublon' : ''}>
                  <td>{x.nom}</td><td>{x.whatsapp}</td><td>{x.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {etudiants.length > 8 && <p className="aide">… et {etudiants.length - 8} autres.</p>}

          {doublons.length > 0 && (
            <label className="case">
              <input type="checkbox" checked={ignorerDoublons} onChange={(e) => setIgnorerDoublons(e.target.checked)} />
              Ignorer les {doublons.length} étudiant(s) déjà présent(s) dans cette promotion
            </label>
          )}

          {erreur && <p className="erreur">{erreur}</p>}
          {progression
            ? <p className="succes">Import en cours… {progression.fait} / {progression.total}. Ne fermez pas la page.</p>
            : <button className="bouton principal plein" onClick={importer}>Importer {aImporter.length} étudiant(s) et générer les codes</button>}
        </>
      )}
      {lignesBrutes.length === 0 && erreur && <p className="erreur">{erreur}</p>}
    </Modale>
  )
}
