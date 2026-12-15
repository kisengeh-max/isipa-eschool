import { useMemo, useState } from 'react'
import Modale from '../../composants/Modale'
import { confirmer } from '../../composants/Dialogues'
import { supabase, appelerFonction } from '../../lib/supabase'
import { cleNom, nettoyerNom } from '../../lib/noms'
import { indexer, trouverEtudiant, trouverFiliere } from '../../lib/rapprochement'

const PAR_ENVOI = 50
const APERCU = 8

// Devine le rôle d'une colonne à partir de son titre
function deviner(titre) {
  const t = cleNom(titre)
  if (/mail|courriel/.test(t)) return 'email'
  if (/whats|tel|phone|numero|contact|gsm/.test(t)) return 'whatsapp'
  if (/filiere|classe|promo|section|option|departement|niveau/.test(t)) return 'filiere'
  if (/nom|prenom|postnom|name|etudiant/.test(t)) return 'nom'
  return 'ignorer'
}

/**
 * Import intelligent (V1.4) :
 *  - lit toutes les feuilles du fichier ;
 *  - reconnaît la filière : colonne « filière », nom de la feuille, ou ligne-titre (« L1 IG ») ;
 *  - reconnaît les étudiants déjà enregistrés et COMPLÈTE leurs données (email, WhatsApp, filière)
 *    au lieu de créer des doublons ;
 *  - crée les nouveaux étudiants et génère leurs codes.
 */
export default function ImportEtudiants({ filieres, promos, existants, onFermer, onTermine }) {
  const [feuilles, setFeuilles] = useState([])        // [{ nom, lignes }]
  const [inclure, setInclure] = useState({})          // index feuille -> bool
  const [filiereFeuille, setFiliereFeuille] = useState({}) // index feuille -> '' (auto) | id
  const [avecTitres, setAvecTitres] = useState(true)
  const [roles, setRoles] = useState([])
  const [correspondances, setCorrespondances] = useState({}) // valeur non reconnue -> id filière | ''
  const [filiereDefaut, setFiliereDefaut] = useState('')
  const [remplacer, setRemplacer] = useState(false)
  const [refusProbables, setRefusProbables] = useState({}) // clé -> true si refusé
  const [erreur, setErreur] = useState('')
  const [progression, setProgression] = useState(null)

  const nomFiliere = (id) => filieres.find((f) => f.id === Number(id))?.nom ?? '—'
  const nomPromo = (id) => promos.find((p) => p.id === id)?.nom ?? ''

  async function lireFichier(e) {
    setErreur('')
    const fichier = e.target.files?.[0]
    if (!fichier) return
    // ---- PDF (V1.6) : noms, emails et numéros reconnus automatiquement
    if (/\.pdf$/i.test(fichier.name) || fichier.type === 'application/pdf') {
      try {
        setErreur('Lecture du PDF…')
        const module = await import('pdfjs-dist')
        const pdfjs = module.getDocument ? module : module.default
        const { default: travailleur } = await import('pdfjs-dist/build/pdf.worker.min.js?url')
        pdfjs.GlobalWorkerOptions.workerSrc = travailleur
        const { lirePdf } = await import('../../lib/pdfListe')
        const feuille = await lirePdf(new Uint8Array(await fichier.arrayBuffer()), filieres, pdfjs, fichier.name)
        setErreur('')
        if (feuille.lignes.length < 2) return setErreur("Aucun étudiant reconnu dans ce PDF.")
        setFeuilles([feuille])
        setInclure({ 0: true })
        setFiliereFeuille({ 0: '' })
        setAvecTitres(true)
        setRoles(['nom', 'email', 'whatsapp'])
      } catch (err) {
        setErreur(err?.message?.includes('PDF') ? err.message : 'PDF illisible. Essayez le fichier Excel d\'origine.')
      }
      return
    }
    try {
      const XLSX = await import('xlsx')
      const classeur = XLSX.read(await fichier.arrayBuffer(), { type: 'array' })
      const lues = classeur.SheetNames.map((nom) => {
        const brutes = XLSX.utils.sheet_to_json(classeur.Sheets[nom], { header: 1, defval: '', raw: false })
          .filter((l) => l.some((c) => String(c).trim() !== ''))
        const nbCol = Math.max(0, ...brutes.map((l) => l.length))
        return { nom, lignes: brutes.map((l) => Array.from({ length: nbCol }, (_, i) => String(l[i] ?? '').trim())) }
      }).filter((f) => f.lignes.length > 0)
      if (lues.length === 0) return setErreur('Le fichier est vide.')
      setFeuilles(lues)
      setInclure(Object.fromEntries(lues.map((_, i) => [i, true])))
      // une feuille nommée comme une filière (« L1 IG ») y est rattachée automatiquement
      setFiliereFeuille(Object.fromEntries(lues.map((f, i) => [i, trouverFiliere(f.nom, filieres)?.id ?? ''])))
      const devines = lues[0].lignes[0].map(deviner)
      if (!devines.includes('nom')) devines[devines.findIndex((r) => r === 'ignorer') >= 0 ? devines.findIndex((r) => r === 'ignorer') : 0] = 'nom'
      setRoles(devines)
    } catch {
      setErreur('Fichier illisible. Utilisez un fichier Excel (.xlsx, .xls) ou CSV.')
    }
  }

  const titres = feuilles[0]
    ? (avecTitres ? feuilles[0].lignes[0] : feuilles[0].lignes[0].map((_, i) => `Colonne ${i + 1}`))
    : []

  // ------------------------------------------------------------------ Lecture des lignes
  const { lignesFichier, valeursInconnues } = useMemo(() => {
    const iNom = roles.map((r, i) => (r === 'nom' ? i : -1)).filter((i) => i >= 0)
    const iEmail = roles.indexOf('email')
    const iWa = roles.indexOf('whatsapp')
    const iFil = roles.indexOf('filiere')
    const inconnues = new Set()
    const parCle = new Map()

    feuilles.forEach((feuille, fi) => {
      if (!inclure[fi]) return
      let courante = filiereFeuille[fi] ? Number(filiereFeuille[fi]) : null
      const lignes = avecTitres ? feuille.lignes.slice(1) : feuille.lignes
      for (const l of lignes) {
        const nonVides = l.filter(Boolean)
        // Ligne-titre : une seule case remplie qui désigne une filière (« L1 IG »)
        if (nonVides.length === 1) {
          const f = trouverFiliere(nonVides[0], filieres)
          if (f) { courante = f.id; continue }
        }
        const nom = nettoyerNom(iNom.map((i) => l[i]).filter(Boolean).join(' '))
        if (!nom) continue
        let filiereId = courante
        if (iFil >= 0 && l[iFil]) {
          const f = trouverFiliere(l[iFil], filieres)
          if (f) filiereId = f.id
          else if (correspondances[l[iFil]]) filiereId = Number(correspondances[l[iFil]])
          else { inconnues.add(l[iFil]); filiereId = null }
        }
        const ligne = {
          nom,
          email: iEmail >= 0 ? l[iEmail] : '',
          whatsapp: iWa >= 0 ? l[iWa] : '',
          filiereId,
        }
        // même nom deux fois dans le fichier : on fusionne
        const cle = cleNom(nom)
        const deja = parCle.get(cle)
        if (deja) {
          deja.email ||= ligne.email
          deja.whatsapp ||= ligne.whatsapp
          deja.filiereId ||= ligne.filiereId
        } else parCle.set(cle, { ...ligne, cle })
      }
    })
    return { lignesFichier: [...parCle.values()], valeursInconnues: [...inconnues] }
  }, [feuilles, inclure, filiereFeuille, avecTitres, roles, correspondances, filieres])

  // ------------------------------------------------------------------ Rapprochement
  const analyse = useMemo(() => {
    const index = indexer(existants)
    const r = { nouveaux: [], majs: [], probables: [], ambigus: [], sansFiliere: [], inchanges: [] }
    for (const l of lignesFichier) {
      const t = trouverEtudiant(l.nom, index, l.filiereId ? [l.filiereId] : null)
      if (t.statut === 'ambigu') { r.ambigus.push({ ...l, candidats: t.candidats }); continue }
      if (t.statut === 'nouveau') {
        const f = l.filiereId || (filiereDefaut ? Number(filiereDefaut) : null)
        if (f) r.nouveaux.push({ ...l, filiereId: f })
        else r.sansFiliere.push(l)
        continue
      }
      const e = t.etudiant
      const changements = {}
      const remplir = (champ, valeur, actuel) => {
        if (!valeur) return
        if (!actuel || (remplacer && actuel !== valeur)) changements[champ] = valeur
      }
      remplir('email', l.email, e.email)
      remplir('whatsapp', l.whatsapp, e.whatsapp)
      if (l.filiereId && (!e.filiere_id || (remplacer && e.filiere_id !== l.filiereId))) changements.filiere_id = l.filiereId
      const element = { ...l, etudiant: e, changements }
      if (t.statut === 'probable') r.probables.push(element)
      else if (Object.keys(changements).length) r.majs.push(element)
      else r.inchanges.push(element)
    }
    return r
  }, [lignesFichier, existants, filiereDefaut, remplacer])

  const probablesAcceptes = analyse.probables.filter((p) => !refusProbables[p.cle])
  const aMettreAJour = [...analyse.majs, ...probablesAcceptes.filter((p) => Object.keys(p.changements).length)]

  async function appliquer() {
    setErreur('')
    const total = aMettreAJour.length + analyse.nouveaux.length
    if (total === 0) return setErreur('Rien à importer ni à compléter.')
    if (!await confirmer({ titre: 'Valider l\'import ?', message: `${analyse.nouveaux.length} nouvel(s) étudiant(s) à créer et ${aMettreAJour.length} à compléter.`, bouton: 'Valider' })) return

    // 1. Compléter les étudiants existants
    let majOk = 0
    const echecsMaj = []
    for (let i = 0; i < aMettreAJour.length; i++) {
      setProgression({ texte: 'Mise à jour', fait: i, total: aMettreAJour.length })
      const m = aMettreAJour[i]
      const { error } = await supabase.from('etudiants').update(m.changements).eq('id', m.etudiant.id)
      if (error) echecsMaj.push(m.etudiant.nom_tel_que_fourni)
      else majOk++
    }

    // 2. Créer les nouveaux (codes générés)
    const resultats = []
    const nouveaux = analyse.nouveaux.map((n) => ({ nom: n.nom, email: n.email, whatsapp: n.whatsapp, filiere_id: n.filiereId }))
    for (let i = 0; i < nouveaux.length; i += PAR_ENVOI) {
      setProgression({ texte: 'Création des comptes', fait: i, total: nouveaux.length })
      const paquet = nouveaux.slice(i, i + PAR_ENVOI)
      const { data, erreur: err } = await appelerFonction('import-etudiants', { etudiants: paquet })
      if (err) resultats.push(...paquet.map((p) => ({ ...p, erreur: err })))
      else resultats.push(...data.resultats.map((r, k) => ({ ...r, filiere_id: paquet[k]?.filiere_id })))
    }
    setProgression(null)
    onTermine(resultats, { majOk, echecsMaj })
  }

  const Liste = ({ elements, rendu }) => (
    <>
      <ul className="liste-simple">{elements.slice(0, APERCU).map(rendu)}</ul>
      {elements.length > APERCU && <p className="aide">… et {elements.length - APERCU} autre(s).</p>}
    </>
  )

  const optionsFilieres = promos.map((p) => (
    <optgroup key={p.id} label={p.nom}>
      {filieres.filter((f) => f.promotion_id === p.id).map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
    </optgroup>
  ))

  return (
    <Modale titre="Importer ou compléter une liste" onFermer={progression ? null : onFermer} large>
      <label>Fichier Excel, CSV ou PDF
        <input type="file" accept=".xlsx,.xls,.csv,.ods,.pdf,application/pdf" onChange={lireFichier} />
      </label>
      <p className="aide marge">
        PDF : seulement un PDF créé par ordinateur (pas une photo ou un scan). Les filières sont reconnues d'après les titres de la liste (« L1 IG »…).
      </p>
      <p className="aide">
        Noms seuls, emails seuls, numéros WhatsApp seuls ou tout à la fois : les étudiants déjà enregistrés
        sont reconnus par leur nom et <strong>complétés</strong>, sans doublon. Les noms ne sont jamais modifiés.
      </p>

      {feuilles.length > 0 && (
        <>
          <h3 className="marge">1. Feuilles et filières</h3>
          {feuilles.map((f, i) => (
            <div key={i} className="ligne-import">
              <label className="case">
                <input type="checkbox" checked={!!inclure[i]} onChange={(e) => setInclure({ ...inclure, [i]: e.target.checked })} />
                <strong>{f.nom}</strong> <span className="aide">({f.lignes.length} lignes)</span>
              </label>
              <select value={filiereFeuille[i]} onChange={(e) => setFiliereFeuille({ ...filiereFeuille, [i]: e.target.value })} disabled={!inclure[i]}>
                <option value="">Filière : d'après une colonne ou les lignes-titres</option>
                {optionsFilieres}
              </select>
            </div>
          ))}

          <label className="case">
            <input type="checkbox" checked={avecTitres} onChange={(e) => setAvecTitres(e.target.checked)} />
            La première ligne de chaque feuille contient les titres des colonnes
          </label>

          <h3 style={{ margin: '16px 0 6px' }}>2. Rôle de chaque colonne</h3>
          <p className="aide">Nom réparti sur plusieurs colonnes (nom, postnom, prénom) : marquez-les toutes « Partie du nom ».</p>
          <div className="colonnes-import">
            {titres.map((t, i) => (
              <label key={i}>{t || `Colonne ${i + 1}`}
                <select value={roles[i] ?? 'ignorer'} onChange={(e) => setRoles(titres.map((_, j) => (j === i ? e.target.value : roles[j] ?? 'ignorer')))}>
                  <option value="nom">Partie du nom</option>
                  <option value="filiere">Filière / classe</option>
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="ignorer">Ignorer</option>
                </select>
              </label>
            ))}
          </div>

          {valeursInconnues.length > 0 && (
            <>
              <h3 style={{ margin: '16px 0 6px' }}>Filières non reconnues</h3>
              <p className="aide">Indiquez à quelle filière correspond chaque valeur trouvée dans le fichier.</p>
              <div className="colonnes-import">
                {valeursInconnues.map((v) => (
                  <label key={v}>« {v} »
                    <select value={correspondances[v] ?? ''} onChange={(e) => setCorrespondances({ ...correspondances, [v]: e.target.value })}>
                      <option value="">— non attribuée —</option>
                      {optionsFilieres}
                    </select>
                  </label>
                ))}
              </div>
            </>
          )}

          <h3 style={{ margin: '16px 0 10px' }}>3. Résultat de l'analyse ({lignesFichier.length} noms lus)</h3>

          <div className="grille-stats">
            <div><strong>{analyse.nouveaux.length}</strong><span className="aide">nouveaux (codes générés)</span></div>
            <div><strong>{aMettreAJour.length}</strong><span className="aide">à compléter</span></div>
            <div><strong>{analyse.inchanges.length}</strong><span className="aide">déjà à jour</span></div>
          </div>

          {analyse.nouveaux.length > 0 && (
            <details>
              <summary>Nouveaux étudiants ({analyse.nouveaux.length})</summary>
              <Liste elements={analyse.nouveaux} rendu={(n) => <li key={n.cle}>{n.nom} <span className="aide">: {nomFiliere(n.filiereId)}</span></li>} />
            </details>
          )}

          {aMettreAJour.length > 0 && (
            <details>
              <summary>Étudiants à compléter ({aMettreAJour.length})</summary>
              <Liste elements={aMettreAJour} rendu={(m) => (
                <li key={m.cle}>{m.etudiant.nom_tel_que_fourni}{' '}
                  <span className="aide">
                    {m.changements.email && `+ email `}{m.changements.whatsapp && `+ WhatsApp `}
                    {m.changements.filiere_id && `filière ${nomFiliere(m.changements.filiere_id)}`}
                  </span>
                </li>
              )} />
            </details>
          )}

          {analyse.probables.length > 0 && (
            <div className="avertissement" style={{ display: 'block' }}>
              <strong>{analyse.probables.length} correspondance(s) probable(s)</strong> : noms incomplets (sans postnom, par exemple).
              Décochez celles qui sont fausses.
              <ul className="liste-simple">
                {analyse.probables.map((p) => (
                  <li key={p.cle}>
                    <label className="case">
                      <input type="checkbox" checked={!refusProbables[p.cle]} onChange={(e) => setRefusProbables({ ...refusProbables, [p.cle]: !e.target.checked })} />
                      « {p.nom} » = {p.etudiant.nom_tel_que_fourni}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {analyse.sansFiliere.length > 0 && (
            <div className="avertissement" style={{ display: 'block' }}>
              <strong>{analyse.sansFiliere.length} nouveau(x) nom(s) sans filière</strong> : ils ne seront pas créés,
              sauf si vous choisissez une filière pour eux.
              <select value={filiereDefaut} onChange={(e) => setFiliereDefaut(e.target.value)}>
                <option value="">— Ne pas les créer —</option>
                {optionsFilieres}
              </select>
              <Liste elements={analyse.sansFiliere} rendu={(n) => <li key={n.cle}>{n.nom}</li>} />
            </div>
          )}

          {analyse.ambigus.length > 0 && (
            <div className="avertissement" style={{ display: 'block' }}>
              <strong>{analyse.ambigus.length} nom(s) ambigu(s)</strong>, ignorés : plusieurs étudiants portent ce nom.
              Complétez-les à la main depuis leur fiche.
              <Liste elements={analyse.ambigus} rendu={(a) => <li key={a.cle}>{a.nom} <span className="aide">({a.candidats.length} étudiants)</span></li>} />
            </div>
          )}

          <label className="case">
            <input type="checkbox" checked={remplacer} onChange={(e) => setRemplacer(e.target.checked)} />
            Remplacer les emails, numéros et filières déjà enregistrés s'ils sont différents
          </label>
          <p className="aide">Décoché : seules les informations manquantes sont ajoutées.</p>

          {erreur && <p className="erreur marge">{erreur}</p>}
          {progression
            ? <p className="succes marge">{progression.texte}… {progression.fait} / {progression.total}. Ne fermez pas la page.</p>
            : <button className="bouton jaune plein" onClick={appliquer}>
                Valider : {analyse.nouveaux.length} à créer, {aMettreAJour.length} à compléter
              </button>}
          <p className="aide">Filières des promotions : {promos.map((p) => `${nomPromo(p.id)} (${filieres.filter((f) => f.promotion_id === p.id).length})`).join(' · ')}</p>
        </>
      )}
      {feuilles.length === 0 && erreur && <p className="erreur">{erreur}</p>}
    </Modale>
  )
}
