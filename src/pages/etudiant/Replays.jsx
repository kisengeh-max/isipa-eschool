import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, appelerFonction, estErreurReseau } from '../../lib/supabase'
import { lireCache, ecrireCache } from '../../lib/horsligne'
import { dateLongue } from '../../lib/dates'
import {
  lireIndex, telecharger, supprimerTelechargement, espaceTelephone, taille, duree, dejaEcoute,
} from '../../lib/replays'
import Icone from '../../composants/Icone'
import LecteurAudio from '../../composants/LecteurAudio'
import { confirmer, notifier } from '../../composants/Dialogues'

const JOUR = 86_400_000

function joursRestants(fin) {
  const j = Math.ceil((Date.parse(fin) - Date.now()) / JOUR)
  if (j <= 0) return 'Dernières heures'
  return j === 1 ? 'Disponible encore 1 jour' : `Disponible encore ${j} jours`
}

/** Regroupe les parties d'un même cours */
function grouper(replays) {
  const groupes = new Map()
  for (const r of replays) {
    const cle = r.enregistrement_id || r.drive_id
    if (!groupes.has(cle)) groupes.set(cle, { cle, titre: r.titre, enseignant: r.enseignant, date: r.date_cours, fin: r.fin_le, ajoute: r.ajoute_le, parties: [] })
    const g = groupes.get(cle)
    g.parties.push(r)
    if (r.ajoute_le > g.ajoute) g.ajoute = r.ajoute_le
  }
  for (const g of groupes.values()) {
    g.parties.sort((a, b) => a.partie - b.partie)
    g.parties.forEach((p) => { p.nb_parties = Math.max(p.nb_parties || 0, g.parties.length) })
  }
  return [...groupes.values()]
}

export default function ReplaysEtudiant({ enLigne }) {
  const [donnees, setDonnees] = useState(null)       // { cle, replays }
  const [index, setIndex] = useState({})             // replays téléchargés
  const [progres, setProgres] = useState({})
  const [enEcoute, setEnEcoute] = useState(null)
  const [espace, setEspace] = useState(null)
  const [majLe, setMajLe] = useState(null)
  const [chargement, setChargement] = useState(true)
  const arrets = useRef({})

  const charger = useCallback(async () => {
    if (!navigator.onLine) return
    const { data, error } = await supabase.rpc('mes_replays')
    if (error || !data) return
    setDonnees(data)
    setMajLe(new Date().toISOString())
    await ecrireCache('etudiant-replays', data)
  }, [])

  useEffect(() => {
    let actif = true
    ;(async () => {
      const c = await lireCache('etudiant-replays')
      if (c && actif) { setDonnees(c.valeur); setMajLe(c.enregistre_le) }
      setIndex(await lireIndex())
      setEspace(await espaceTelephone())
      setChargement(false)
      await charger()
      // demande au serveur de regarder s'il y a de nouveaux fichiers sur Drive (au plus toutes les 10 min)
      if (navigator.onLine) {
        const { data } = await appelerFonction('gerer-etudiant', { action: 'replays_synchro' })
        if (actif && (data?.ajoutes || data?.retires)) charger()
      }
    })()
    return () => { actif = false }
  }, [charger, enLigne])

  useEffect(() => () => { Object.values(arrets.current).forEach((c) => c.abort()) }, [])

  const groupes = useMemo(() => grouper(donnees?.replays ?? []), [donnees])
  const telecharges = Object.values(index).sort((a, b) => (b.date_cours || '').localeCompare(a.date_cours || '') || a.partie - b.partie)
  const totalTelecharge = telecharges.reduce((n, r) => n + (r.taille || 0), 0)

  async function lancerTelechargement(r) {
    if (!navigator.onLine) return notifier('Connexion Internet nécessaire pour télécharger.', 'erreur')
    if (espace && r.taille && espace.libre && r.taille > espace.libre) return notifier('Pas assez de place sur le téléphone.', 'erreur')
    const controle = new AbortController()
    arrets.current[r.drive_id] = controle
    setProgres((p) => ({ ...p, [r.drive_id]: 0 }))
    try {
      const i = await telecharger(r, donnees?.cle, (v) => setProgres((p) => ({ ...p, [r.drive_id]: v })), controle.signal)
      setIndex({ ...i })
      setEspace(await espaceTelephone())
      notifier('Cours téléchargé : écoute possible sans Internet.')
    } catch (e) {
      if (e?.name !== 'AbortError') notifier(estErreurReseau(e) ? 'Connexion perdue : téléchargement interrompu.' : (e?.message || 'Téléchargement impossible.'), 'erreur')
    } finally {
      delete arrets.current[r.drive_id]
      setProgres((p) => { const n = { ...p }; delete n[r.drive_id]; return n })
    }
  }

  async function effacer(r) {
    if (!(await confirmer({ titre: 'Supprimer du téléphone ?', message: `« ${r.titre} »${r.nb_parties > 1 ? `, partie ${r.partie}` : ''} ne sera plus disponible sans Internet.`, bouton: 'Supprimer', danger: true }))) return
    if (enEcoute?.drive_id === r.drive_id) setEnEcoute(null)
    setIndex({ ...(await supprimerTelechargement(r.drive_id)) })
    setEspace(await espaceTelephone())
  }

  function suivante(r) {
    const liste = groupes.find((g) => g.parties.some((p) => p.drive_id === r.drive_id))?.parties
      ?? telecharges.filter((t) => t.titre === r.titre && t.date_cours === r.date_cours)
    const s = liste.find((p) => p.partie === r.partie + 1)
    if (s) setEnEcoute({ ...s, nb_parties: r.nb_parties })
  }

  const BoutonsPartie = ({ r }) => {
    const p = progres[r.drive_id]
    const surTel = !!index[r.drive_id]
    return (
      <div className="partie-actions">
        <button className="bouton jaune petit" onClick={() => setEnEcoute(r)} disabled={!surTel && !enLigne}>
          <Icone nom={enEcoute?.drive_id === r.drive_id ? 'ecouteur' : 'lecture'} taille={16} />Écouter
        </button>
        {surTel ? (
          <button className="bouton petit telecharge" onClick={() => effacer(r)} aria-label="Supprimer du téléphone"><Icone nom="coche" taille={16} />Sur le téléphone</button>
        ) : p !== undefined ? (
          <button className="bouton petit progression-bouton" onClick={() => arrets.current[r.drive_id]?.abort()} style={{ '--p': `${Math.round(p * 100)}%` }} aria-label="Annuler le téléchargement">
            <span>{Math.round(p * 100)} %</span><Icone nom="fermer" taille={14} />
          </button>
        ) : (
          <button className="bouton petit" onClick={() => lancerTelechargement(r)} disabled={!enLigne}><Icone nom="telecharger" taille={16} />{taille(r.taille) || 'Télécharger'}</button>
        )}
      </div>
    )
  }

  if (chargement) return <p className="aide centre" style={{ marginTop: 30 }}>Chargement…</p>

  return (
    <div className="cascade" key="replays">
      <div className="titre-onglet">
        <h2>Replays</h2>
        <span className="sous">{groupes.length ? `${groupes.length} cours disponible${groupes.length > 1 ? 's' : ''}` : ''}</span>
      </div>

      {groupes.length === 0 && (
        <div className="carte vide"><Icone nom="casque" />
          <div>Aucun replay pour le moment.</div>
          <p className="sous" style={{ marginTop: 6 }}>Les cours enregistrés apparaissent ici pendant 6 jours.</p>
        </div>
      )}

      {groupes.map((g) => {
        const nouveau = Date.now() - Date.parse(g.ajoute) < 2 * JOUR && !g.parties.some((p) => dejaEcoute(p.drive_id))
        const total = g.parties.reduce((n, p) => n + (p.duree || 0), 0)
        return (
          <article key={g.cle} className="carte replay">
            <div className="replay-tete">
              <span className="replay-icone"><Icone nom="casque" /></span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>{g.titre}</strong>
                <span className="sous">{g.date ? dateLongue(g.date) : ''}{g.enseignant ? ` · ${g.enseignant}` : ''}{total ? ` · ${duree(total)}` : ''}</span>
              </div>
              {nouveau && <span className="pastille jaune">Nouveau</span>}
            </div>
            {g.parties.map((r) => (
              <div key={r.drive_id} className="replay-partie">
                <div className="replay-partie-info">
                  <strong>{g.parties.length > 1 ? `Partie ${r.partie}` : 'Cours complet'}</strong>
                  <small>{[duree(r.duree), taille(r.taille), r.signets?.length ? `${r.signets.length} signet${r.signets.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</small>
                </div>
                <BoutonsPartie r={r} />
              </div>
            ))}
            <p className="replay-fin"><Icone nom="horloge" taille={14} />{joursRestants(g.fin)}</p>
          </article>
        )
      })}

      {telecharges.length > 0 && (
        <section>
          <h2>Mes cours téléchargés</h2>
          <div className="carte pad">
            <div className="espace-tel">
              <div><strong>{taille(totalTelecharge)}</strong><small>utilisés par vos cours</small></div>
              {espace?.libre ? <div><strong>{taille(espace.libre)}</strong><small>encore disponibles</small></div> : null}
            </div>
            {telecharges.map((r) => (
              <div key={r.drive_id} className="replay-partie">
                <div className="replay-partie-info">
                  <strong>{r.titre}{r.nb_parties > 1 ? ` · partie ${r.partie}` : ''}</strong>
                  <small>{[r.date_cours ? dateLongue(r.date_cours) : '', duree(r.duree), taille(r.taille)].filter(Boolean).join(' · ')}</small>
                </div>
                <div className="partie-actions">
                  <button className="bouton jaune petit" onClick={() => setEnEcoute(r)}><Icone nom="lecture" taille={16} />Écouter</button>
                  <button className="icone-bouton" onClick={() => effacer(r)} aria-label="Supprimer du téléphone"><Icone nom="corbeille" /></button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {majLe && <p className="aide centre" style={{ marginTop: 14 }}>Liste mise à jour le {new Date(majLe).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>}

      {enEcoute && <div style={{ height: 250 }} aria-hidden="true" />}
      {enEcoute && (
        <LecteurAudio key={enEcoute.drive_id} replay={enEcoute} cle={donnees?.cle} enLigne={enLigne}
          onFermer={() => setEnEcoute(null)} onSuivante={() => suivante(enEcoute)} />
      )}
    </div>
  )
}
