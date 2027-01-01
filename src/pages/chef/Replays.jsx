import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, appelerFonction } from '../../lib/supabase'
import { chargerPromotions } from './donnees'
import { dateISO, dateLongue, heureCourte, moment, dateHeure } from '../../lib/dates'
import { couleurPromo, stylePromo } from '../../lib/promotions'
import { taille, duree, horloge } from '../../lib/replays'
import { envoyerFile } from '../../lib/horsligne'
import * as E from '../../lib/enregistreur'
import * as D from '../../lib/dossierPC'
import { fenetrePossible, ouvrirFenetre, fenetreOuverte } from '../../lib/fenetreFlottante'
import Icone from '../../composants/Icone'
import LecteurAudio from '../../composants/LecteurAudio'
import { confirmer, notifier } from '../../composants/Dialogues'

const JOUR = 86_400_000
const lienDriveFichier = (id) => `https://drive.google.com/file/d/${id}/view`
const finReplay = (r) => (r.prolonge_jusqu && r.prolonge_jusqu > r.expire_le ? r.prolonge_jusqu : r.expire_le)

export default function Replays() {
  const [params, setParams] = useSearchParams()
  const onglet = params.get('onglet') || 'enregistrer'
  const [promos, setPromos] = useState([])
  const [replays, setReplays] = useState([])
  const [reglages, setReglages] = useState({})
  const [erreur, setErreur] = useState('')

  const chargerReplays = useCallback(async () => {
    const [{ data: r, error }, { data: g }] = await Promise.all([
      supabase.from('replays').select('*').order('date_cours', { ascending: false, nullsFirst: false }).order('partie'),
      supabase.from('reglages').select('cle, valeur'),
    ])
    if (error) { setErreur('Chargement impossible. Vérifiez la connexion (et que la mise à jour SQL V2 a bien été faite).'); return }
    setErreur('')
    setReplays(r ?? [])
    setReglages(Object.fromEntries((g ?? []).map((x) => [x.cle, x.valeur ?? ''])))
  }, [])

  useEffect(() => {
    chargerPromotions().then(setPromos).catch(() => {})
    chargerReplays()
    envoyerFile()
  }, [chargerReplays])

  const aEffacer = replays.filter((r) => Date.parse(finReplay(r)) < Date.now())

  return (
    <>
      <div className="titre-vue">
        <div>
          <h1>Replays</h1>
          <p className="sous">Enregistrement des cours en salle et réécoute par les étudiants pendant 6 jours</p>
        </div>
      </div>
      <div className="onglets">
        {[['enregistrer', 'Enregistrer'], ['liste', `Replays${replays.length ? ` (${replays.length})` : ''}`], ['reglages', 'Réglages Drive']].map(([k, n]) => (
          <button key={k} className={onglet === k ? 'actif' : ''} onClick={() => setParams({ onglet: k }, { replace: true })}>
            {n}{k === 'liste' && aEffacer.length > 0 && <b className="badge-inline">{aEffacer.length}</b>}
          </button>
        ))}
      </div>
      {erreur && <p className="erreur marge">{erreur}</p>}
      <div key={onglet} className="entree" style={{ marginTop: 14 }}>
        {onglet === 'enregistrer' && <Enregistrer promos={promos} replays={replays} reglages={reglages} />}
        {onglet === 'liste' && <Liste promos={promos} replays={replays} reglages={reglages} recharger={chargerReplays} />}
        {onglet === 'reglages' && <Reglages reglages={reglages} recharger={chargerReplays} />}
      </div>
    </>
  )
}

// =====================================================================
// ENREGISTRER (ordinateur de la salle)
// =====================================================================
function Niveau({ nom, valeur }) {
  const absent = valeur === null || valeur === undefined
  return (
    <div className={`niveau ${absent ? 'absent' : ''}`}>
      <span>{nom}</span>
      <div className="piste"><b style={{ width: `${Math.round((valeur ?? 0) * 100)}%` }} /></div>
    </div>
  )
}

function Enregistrer({ promos, replays, reglages }) {
  const [etat, setEtat] = useState(E.lireEtat())
  const [dossier, setDossier] = useState(null)
  const [perm, setPerm] = useState('prompt')
  const [cours, setCours] = useState([])
  const [promoId, setPromoId] = useState(null)
  const [horaireId, setHoraireId] = useState('')
  const [titre, setTitre] = useState('')
  const [enseignant, setEnseignant] = useState('')
  const [micro, setMicro] = useState(true)
  const [meet, setMeet] = useState(E.sonMeetPossible())
  const [interrompu, setInterrompu] = useState(null)
  const [fichiers, setFichiers] = useState([])
  const [occupe, setOccupe] = useState(false)

  useEffect(() => E.abonner(setEtat), [])
  useEffect(() => {
    (async () => {
      const d = await D.dossierMemorise()
      setDossier(d)
      if (d) setPerm(await D.autorisation(d))
      setInterrompu(await E.enregistrementInterrompu())
    })()
  }, [])

  const listerPC = useCallback(async () => {
    if (dossier && perm === 'granted') { try { setFichiers(await D.listerFichiers(dossier)) } catch { setFichiers([]) } }
  }, [dossier, perm])
  useEffect(() => { listerPC() }, [listerPC, etat.statut, etat.parties.length])

  // Cours du jour : sélection automatique de celui qui commence ou qui est en cours
  useEffect(() => {
    supabase.from('horaires').select('*').eq('date', dateISO()).order('heure_debut').then(({ data }) => {
      const liste = data ?? []
      setCours(liste)
      const maintenant = new Date()
      const actuel = liste.find((h) => maintenant >= new Date(moment(h.date, h.heure_debut) - 20 * 60_000) && maintenant <= moment(h.date, h.heure_fin))
      if (actuel) choisirCours(actuel)
    })
  }, [])
  useEffect(() => { if (!promoId && promos.length) setPromoId(promos[0].id) }, [promos, promoId])

  function choisirCours(h) {
    if (!h) { setHoraireId(''); return }
    setHoraireId(h.id); setPromoId(h.promotion_id); setTitre(h.intitule_cours); setEnseignant(h.enseignant || '')
  }

  async function choisirDossier() {
    try {
      const d = await D.choisirDossier()
      setDossier(d); setPerm('granted')
      notifier('Dossier E-SCHOOL prêt : les cours y seront enregistrés.')
    } catch (e) {
      if (e?.name !== 'AbortError') notifier('Choix du dossier impossible.', 'erreur')
    }
  }

  async function autoriser() {
    setPerm(await D.autorisation(dossier, true))
  }

  async function demarrer() {
    const promo = promos.find((p) => p.id === Number(promoId))
    if (!promo) return notifier('Choisissez la promotion.', 'erreur')
    if (!titre.trim()) return notifier('Indiquez le nom du cours.', 'erreur')
    const ok = await E.demarrer({
      promotion: { id: promo.id, nom: promo.nom }, titre, enseignant, horaire_id: horaireId || null,
      micro, meet, dossier: D.dossierPossible() && perm === 'granted' ? dossier : null,
    })
    if (ok && fenetrePossible()) { try { await ouvrirFenetre() } catch { /* un clic sur « Fenêtre flottante » suffira */ } }
  }

  async function reprendre(continuer) {
    setOccupe(true)
    try {
      const r = await E.reparer(interrompu, dossier)
      setInterrompu(null)
      if (continuer) {
        await E.demarrer({
          promotion: r.promotion, titre: r.titre, enseignant: r.enseignant, horaire_id: r.horaire_id,
          micro, meet, dossier: D.dossierPossible() && perm === 'granted' ? dossier : null, reprise: r,
        })
      } else {
        notifier('Fichier réparé : il est prêt à être envoyé sur Drive.')
        listerPC()
      }
    } finally { setOccupe(false) }
  }

  async function arreter() {
    if (!(await confirmer({ titre: "Arrêter l'enregistrement ?", message: 'Le fichier sera terminé et prêt à être déposé sur Google Drive.', bouton: 'Arrêter' }))) return
    await E.arreter()
  }

  async function supprimerDuPC(f) {
    if (!(await confirmer({ titre: 'Supprimer du PC ?', message: `${f.nom}\n\nCe fichier est déjà sur Google Drive.`, bouton: 'Supprimer', danger: true }))) return
    try { await D.supprimerFichier(dossier, f.nom); listerPC() } catch { notifier('Suppression impossible.', 'erreur') }
  }

  const surDrive = useMemo(() => new Set(replays.map((r) => r.nom_fichier)), [replays])
  const actif = etat.statut === 'enregistre' || etat.statut === 'finalisation'
  const promoActive = promos.find((p) => p.id === (etat.promotion?.id ?? Number(promoId)))

  if (!E.enregistrementPossible()) {
    return <div className="avertissement"><Icone nom="alerte" />Ce navigateur ne peut pas enregistrer. Utilisez Google Chrome sur l'ordinateur de la salle.</div>
  }

  return (
    <div className="grille-enr">
      <div>
        {!E.sonMeetPossible() && !actif && (
          <div className="consigne" style={{ marginTop: 0 }}>
            <Icone nom="alerte" />
            <div>Sur téléphone, seul le micro peut être enregistré. Pour enregistrer le cours Meet, utilisez <strong>Google Chrome sur l'ordinateur de la salle</strong>.</div>
          </div>
        )}
        {interrompu && !actif && (
          <div className="carte pad carte-alerte" style={{ marginBottom: 14 }}>
            <h3><Icone nom="alerte" /> Enregistrement interrompu</h3>
            <p style={{ margin: '6px 0 12px' }}>
              « {interrompu.titre} » ({interrompu.promotion?.nom}), partie {interrompu.partie}, sauvegardé jusqu'au {dateHeure(interrompu.maj_le)}
              {' '}(coupure de courant ou Chrome fermé). Le son enregistré jusque-là est conservé.
            </p>
            <div className="outils" style={{ marginBottom: 0 }}>
              <button className="bouton jaune" disabled={occupe} onClick={() => reprendre(true)}><Icone nom="rec" />Réparer et continuer le cours</button>
              <button className="bouton" disabled={occupe} onClick={() => reprendre(false)}><Icone nom="coche" />Réparer et terminer</button>
            </div>
          </div>
        )}

        {actif ? (
          <div className="carte rec-panneau" style={stylePromo(promoActive)}>
            <div className="rec-haut">
              <span className="rec-point" />
              <span className="rec-libelle">{etat.statut === 'finalisation' ? 'FINALISATION…' : 'ENREGISTREMENT EN COURS'}</span>
              <span className="rec-temps">{E.formatTemps(etat.secondesTotal)}</span>
            </div>
            <h3 className="rec-titre">{etat.titre}</h3>
            <p className="sous">
              {etat.promotion?.nom} · Partie {etat.partie} · {taille(etat.octetsPartie) || '0 Ko'}
              {' · '}{etat.derniereSauvegarde ? `sauvegardé il y a ${Math.round((Date.now() - etat.derniereSauvegarde) / 1000)} s` : 'première sauvegarde dans moins d\'1 minute'}
            </p>
            <div className="niveaux">
              <Niveau nom="Micro" valeur={etat.niveaux.micro} />
              <Niveau nom="Meet" valeur={etat.niveaux.meet} />
            </div>
            {etat.meetPerdu && (
              <div className="avertissement"><Icone nom="alerte" /><span style={{ flex: 1 }}>Le son de Meet est coupé (partage arrêté). Le micro continue d'enregistrer.</span>
                <button className="bouton petit" onClick={() => E.reconnecterMeet()}>Reconnecter Meet</button></div>
            )}
            {etat.silence && <div className="avertissement"><Icone nom="alerte" />Aucun son depuis 2 minutes : vérifiez le micro et le son de Meet.</div>}
            {etat.erreurEcriture && <div className="avertissement"><Icone nom="alerte" />{etat.erreurEcriture}</div>}
            {!etat.surDisque && <div className="avertissement"><Icone nom="telecharger" />Sans dossier E-SCHOOL : chaque partie sera téléchargée (dossier Téléchargements) à la fin.</div>}
            <div className="outils" style={{ margin: '14px 0 0' }}>
              <button className="bouton jaune" onClick={() => { const s = E.marquer(); if (s) notifier(`Signet ajouté à ${horloge(s.seconde)}`) }} disabled={etat.statut !== 'enregistre'}>
                <Icone nom="signet" />Marquer ce moment
              </button>
              {fenetrePossible() && !fenetreOuverte() && (
                <button className="bouton" onClick={() => ouvrirFenetre().catch(() => notifier('Fenêtre flottante impossible.', 'erreur'))}><Icone nom="fenetre" />Fenêtre flottante</button>
              )}
              <button className="bouton rouge-plein" onClick={arreter} disabled={etat.statut !== 'enregistre'}><Icone nom="stop" />Arrêter</button>
            </div>
            {etat.signets.length > 0 && (
              <div className="signets-edition">
                <p className="aide" style={{ marginBottom: 6 }}>Signets (touchez le texte pour le renommer) :</p>
                {etat.signets.map((s) => (
                  <div key={s.id} className="signet-ligne">
                    <span className="pastille bleue">P{s.partie} · {horloge(s.seconde)}</span>
                    <input defaultValue={s.libelle} maxLength={80} onBlur={(e) => e.target.value !== s.libelle && E.renommerSignet(s.id, e.target.value)} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="carte pad">
            <h3 style={{ marginBottom: 12 }}>Nouvel enregistrement</h3>
            {cours.length > 0 && (
              <label>Cours d'aujourd'hui
                <select value={horaireId} onChange={(e) => choisirCours(cours.find((h) => h.id === e.target.value))}>
                  <option value="">Autre cours (saisir ci-dessous)</option>
                  {cours.map((h) => (
                    <option key={h.id} value={h.id}>
                      {heureCourte(h.heure_debut)} – {promos.find((p) => p.id === h.promotion_id)?.nom ?? ''} – {h.intitule_cours}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="puces" style={{ marginBottom: 12 }}>
              {promos.map((p) => (
                <button key={p.id} className={Number(promoId) === p.id ? 'actif' : ''} style={Number(promoId) === p.id ? { background: couleurPromo(p), color: '#fff' } : undefined}
                  onClick={() => { setPromoId(p.id); setHoraireId('') }}>{p.nom}</button>
              ))}
            </div>
            <div className="deux-colonnes">
              <label>Nom du cours<input value={titre} onChange={(e) => { setTitre(e.target.value); setHoraireId('') }} placeholder="Ex. Comptabilité générale" maxLength={80} /></label>
              <label>Enseignant<input value={enseignant} onChange={(e) => setEnseignant(e.target.value)} placeholder="Facultatif" maxLength={80} /></label>
            </div>
            <p className="aide" style={{ marginBottom: 6 }}>Son à enregistrer</p>
            <label className="case"><input type="checkbox" checked={micro} onChange={(e) => setMicro(e.target.checked)} />Micro de la salle (voix de l'enseignant)</label>
            <label className="case"><input type="checkbox" checked={meet} disabled={!E.sonMeetPossible()} onChange={(e) => setMeet(e.target.checked)} />Son du cours Meet (étudiants à distance)</label>

            {meet && (
              <div className="consigne">
                <Icone nom="alerte" />
                <div>Au démarrage, Chrome ouvre une fenêtre : choisissez l'onglet <strong>« Onglet Chrome »</strong> du cours <strong>Meet</strong>,
                  puis cochez <strong>« Partager aussi l'audio de l'onglet »</strong> avant de cliquer sur « Partager ».</div>
              </div>
            )}

            <button className="bouton jaune plein grand-bouton" onClick={demarrer} disabled={etat.statut === 'preparation' || (D.dossierPossible() && perm !== 'granted')}>
              <Icone nom="rec" />{etat.statut === 'preparation' ? 'Préparation…' : "Démarrer l'enregistrement"}
            </button>
            {D.dossierPossible() && perm !== 'granted' && <p className="aide centre" style={{ marginTop: 8 }}>Choisissez d'abord le dossier E-SCHOOL de ce PC (à droite ou ci-dessous).</p>}
            {etat.erreur && <p className="erreur" style={{ marginTop: 10 }}>{etat.erreur}</p>}
            {etat.dernier && (
              <div className="succes-bloc">
                <Icone nom="coche" />
                <div>
                  <strong>« {etat.dernier.titre} » est enregistré</strong> ({etat.dernier.parties.length} fichier{etat.dernier.parties.length > 1 ? 's' : ''}, {etat.dernier.signets.length} signet{etat.dernier.signets.length > 1 ? 's' : ''}).
                  {' '}Déposez maintenant {etat.dernier.parties.length > 1 ? 'les fichiers' : 'le fichier'} du dossier E-SCHOOL dans le dossier Google Drive.
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        <div className="carte pad">
          <h3 style={{ marginBottom: 8 }}><Icone nom="dossier" /> Dossier E-SCHOOL de ce PC</h3>
          {!D.dossierPossible() ? (
            <p className="aide">Ce navigateur ne peut pas écrire dans un dossier : chaque partie sera téléchargée dans « Téléchargements ». Pour le dossier E-SCHOOL, utilisez Google Chrome sur ordinateur.</p>
          ) : !dossier ? (
            <>
              <p className="aide" style={{ marginBottom: 10 }}>À faire une seule fois : choisissez « Documents » (le dossier E-SCHOOL y sera créé) ou un dossier E-SCHOOL existant.</p>
              <button className="bouton bleu plein" onClick={choisirDossier}><Icone nom="dossier" />Choisir le dossier E-SCHOOL</button>
            </>
          ) : perm !== 'granted' ? (
            <>
              <p className="aide" style={{ marginBottom: 10 }}>Chrome demande de confirmer l'accès au dossier « {dossier.name} ».</p>
              <button className="bouton bleu plein" onClick={autoriser}><Icone nom="cle" />Autoriser le dossier E-SCHOOL</button>
              <button className="bouton lien" style={{ marginTop: 6 }} onClick={choisirDossier}>Choisir un autre dossier</button>
            </>
          ) : (
            <>
              <p className="sous" style={{ marginBottom: 10 }}>Dossier « {dossier.name} » prêt · <button className="bouton lien" onClick={choisirDossier} disabled={actif}>changer</button></p>
              {fichiers.length === 0 && <p className="aide">Aucun enregistrement dans le dossier pour le moment.</p>}
              <div className="fichiers-pc">
                {fichiers.map((f) => {
                  const ok = surDrive.has(f.nom)
                  const enEcriture = actif && f.nom.includes(`_p${etat.partie}_`) && Date.now() - f.modifie < 3 * 60_000
                  return (
                    <div key={f.nom} className="fichier-pc">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong title={f.nom}>{f.nom}</strong>
                        <small>{taille(f.taille)} · {dateHeure(f.modifie)}</small>
                      </div>
                      {enEcriture ? <span className="pastille rouge"><Icone nom="rec" />En cours</span>
                        : ok ? <span className="pastille verte"><Icone nom="coche" />Sur Drive</span>
                          : <span className="pastille jaune">À envoyer</span>}
                      {ok && !enEcriture && <button className="icone-bouton" onClick={() => supprimerDuPC(f)} aria-label="Supprimer du PC"><Icone nom="corbeille" /></button>}
                    </div>
                  )
                })}
              </div>
              {reglages.drive_dossier && (
                <a className="bouton plein" style={{ marginTop: 12 }} href={reglages.drive_dossier} target="_blank" rel="noreferrer"><Icone nom="nuage" />Ouvrir le dossier Google Drive</a>
              )}
              <p className="aide" style={{ marginTop: 10 }}>
                Déposez les fichiers « À envoyer » dans le dossier Drive (glisser-déposer). Ils apparaissent ensuite chez les étudiants
                et passent automatiquement à « Sur Drive ».
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// =====================================================================
// LISTE DES REPLAYS
// =====================================================================
function Liste({ promos, replays, reglages, recharger }) {
  const [filtre, setFiltre] = useState('tous')
  const [synchro, setSynchro] = useState(false)
  const [enEcoute, setEnEcoute] = useState(null)
  const [menu, setMenu] = useState(null)

  async function actualiser() {
    setSynchro(true)
    const { data, erreur } = await appelerFonction('gerer-etudiant', { action: 'replays_synchro', force: true })
    setSynchro(false)
    if (erreur) return notifier(erreur, 'erreur')
    notifier(`${data.total} fichier(s) audio sur Drive · ${data.ajoutes} nouveau(x)${data.retires ? ` · ${data.retires} retiré(s)` : ''}`)
    recharger()
  }

  async function modifier(r, champs, message) {
    const { error } = await supabase.from('replays').update(champs).eq('id', r.id)
    if (error) return notifier('Modification impossible.', 'erreur')
    notifier(message)
    setMenu(null)
    recharger()
  }

  const prolonger = (r, jours) => {
    const base = Math.max(Date.now(), Date.parse(finReplay(r)))
    modifier(r, { prolonge_jusqu: new Date(base + jours * JOUR).toISOString() }, `Visible ${jours} jours de plus.`)
  }

  async function ecouter(r) {
    let signets = []
    if (r.enregistrement_id) {
      const { data } = await supabase.from('signets').select('seconde, libelle').eq('enregistrement_id', r.enregistrement_id).eq('partie', r.partie).order('seconde')
      signets = data ?? []
    }
    const nb = replays.filter((x) => x.enregistrement_id && x.enregistrement_id === r.enregistrement_id).length || 1
    setEnEcoute({ ...r, signets, nb_parties: nb })
  }

  const maintenant = Date.now()
  const visibles = replays.filter((r) => Date.parse(finReplay(r)) >= maintenant)
  const expires = replays.filter((r) => Date.parse(finReplay(r)) < maintenant)
  const nonReconnus = visibles.filter((r) => !r.promotion_id)
  const filtres = visibles.filter((r) => r.promotion_id && (filtre === 'tous' || r.promotion_id === filtre))

  const Ligne = ({ r, expire }) => {
    const promo = promos.find((p) => p.id === r.promotion_id)
    const fin = finReplay(r)
    const jours = Math.ceil((Date.parse(fin) - maintenant) / JOUR)
    return (
      <div className={`ligne carte replay-chef ${r.masque ? 'masque' : ''}`} style={promo ? stylePromo(promo) : undefined}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <strong>{r.titre || r.nom_fichier}{r.partie > 1 || replays.some((x) => x.enregistrement_id && x.enregistrement_id === r.enregistrement_id && x.id !== r.id) ? ` · partie ${r.partie}` : ''}</strong>
          <div className="sous" style={{ fontSize: '.84rem' }}>
            {[r.date_cours ? dateLongue(r.date_cours) : '', r.enseignant, duree(r.duree), taille(r.taille)].filter(Boolean).join(' · ')}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {promo ? <span className="pastille promo">{promo.nom}</span> : <span className="pastille rouge">Promotion inconnue</span>}
            {r.masque ? <span className="pastille grise"><Icone nom="oeilBarre" />Masqué</span>
              : expire ? <span className="pastille rouge">Expiré le {dateHeure(fin)}</span>
                : <span className={`pastille ${jours <= 1 ? 'rouge' : 'verte'}`}><Icone nom="horloge" />{r.prolonge_jusqu ? 'Prolongé · ' : ''}{jours <= 1 ? 'Dernier jour' : `encore ${jours} j`}</span>}
          </div>
        </div>
        <div className="actions">
          {reglages.google_cle && <button className="bouton petit" onClick={() => ecouter(r)}><Icone nom="lecture" taille={16} />Écouter</button>}
          <button className="bouton petit" onClick={() => setMenu(menu === r.id ? null : r.id)} aria-label="Plus d'actions"><Icone nom="points" taille={16} /></button>
        </div>
        {menu === r.id && (
          <div className="menu-replay">
            {!r.promotion_id && (
              <label style={{ margin: 0, width: '100%' }}>Attribuer à
                <select defaultValue="" onChange={(e) => e.target.value && modifier(r, { promotion_id: Number(e.target.value) }, 'Promotion attribuée.')}>
                  <option value="">Choisir la promotion…</option>
                  {promos.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                </select>
              </label>
            )}
            <button className="bouton petit" onClick={() => prolonger(r, 3)}>+3 jours</button>
            <button className="bouton petit" onClick={() => prolonger(r, 7)}>+7 jours</button>
            <button className="bouton petit" onClick={() => prolonger(r, 30)}>+30 jours</button>
            <button className="bouton petit" onClick={() => modifier(r, { masque: !r.masque }, r.masque ? 'Replay de nouveau visible.' : 'Replay masqué aux étudiants.')}>
              <Icone nom={r.masque ? 'oeil' : 'oeilBarre'} taille={16} />{r.masque ? 'Afficher' : 'Masquer'}
            </button>
            <a className="bouton petit" href={lienDriveFichier(r.drive_id)} target="_blank" rel="noreferrer"><Icone nom="externe" taille={16} />Ouvrir dans Drive</a>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="outils">
        <button className="bouton bleu" onClick={actualiser} disabled={synchro}><Icone nom="actualiser" />{synchro ? 'Lecture du Drive…' : 'Actualiser depuis Drive'}</button>
        <span className="aide">{reglages.derniere_synchro ? `Dernière lecture : ${dateHeure(reglages.derniere_synchro)}` : 'Le Drive est relu automatiquement (au plus toutes les 10 minutes).'}</span>
      </div>
      {!reglages.drive_dossier && <div className="avertissement"><Icone nom="alerte" />Réglez d'abord le dossier Google Drive (onglet « Réglages Drive »).</div>}

      {nonReconnus.length > 0 && (
        <section>
          <h2>À classer ({nonReconnus.length})</h2>
          <p className="aide marge">Fichiers dont la promotion n'a pas été reconnue (nom de fichier modifié ?). Attribuez-les avec le bouton « … ».</p>
          {nonReconnus.map((r) => <Ligne key={r.id} r={r} />)}
        </section>
      )}

      <div className="puces" style={{ marginTop: 6 }}>
        <button className={filtre === 'tous' ? 'actif' : ''} onClick={() => setFiltre('tous')}>Toutes<span className="n">{visibles.filter((r) => r.promotion_id).length}</span></button>
        {promos.map((p) => (
          <button key={p.id} className={filtre === p.id ? 'actif' : ''} onClick={() => setFiltre(p.id)}>{p.nom}<span className="n">{visibles.filter((r) => r.promotion_id === p.id).length}</span></button>
        ))}
      </div>
      {filtres.length === 0 && <div className="carte vide"><Icone nom="casque" /><div>Aucun replay visible.</div></div>}
      <div className="cascade">{filtres.map((r) => <Ligne key={r.id} r={r} />)}</div>

      {expires.length > 0 && (
        <section>
          <h2>À effacer du Drive ({expires.length})</h2>
          <p className="aide marge">
            Ces replays ont dépassé 6 jours : les étudiants ne les voient plus. Ouvrez chaque fichier dans Drive puis mettez-le à la corbeille
            (ou prolongez-le). Il disparaît de cette liste à la prochaine lecture du Drive.
          </p>
          {expires.map((r) => <Ligne key={r.id} r={r} expire />)}
        </section>
      )}

      {enEcoute && <LecteurAudio key={enEcoute.drive_id} replay={enEcoute} cle={reglages.google_cle} onFermer={() => setEnEcoute(null)} />}
    </>
  )
}

// =====================================================================
// RÉGLAGES DRIVE
// =====================================================================
function Reglages({ reglages, recharger }) {
  const [dossierDrive, setDossierDrive] = useState(reglages.drive_dossier ?? '')
  const [cle, setCle] = useState(reglages.google_cle ?? '')
  const [test, setTest] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const dejaRegle = !!(reglages.drive_dossier && reglages.google_cle)
  const [modifier, setModifier] = useState(false)

  useEffect(() => { setDossierDrive(reglages.drive_dossier ?? ''); setCle(reglages.google_cle ?? '') }, [reglages.drive_dossier, reglages.google_cle])

  async function enregistrer() {
    if (!/folders\/|^[A-Za-z0-9_-]{20,}$/.test(dossierDrive.trim())) return notifier('Collez le lien du dossier Drive (il contient « /folders/ »).', 'erreur')
    if (!/^AIza[0-9A-Za-z_-]{20,}$/.test(cle.trim())) return notifier('La clé Google commence par « AIza ». Vérifiez-la.', 'erreur')
    setOccupe(true); setTest(null)
    const maintenant = new Date().toISOString()
    const { error } = await supabase.from('reglages').upsert([
      { cle: 'drive_dossier', valeur: dossierDrive.trim(), modifie_le: maintenant },
      { cle: 'google_cle', valeur: cle.trim(), modifie_le: maintenant },
    ])
    if (error) { setOccupe(false); return notifier('Enregistrement impossible.', 'erreur') }
    const { data, erreur } = await appelerFonction('gerer-etudiant', { action: 'replays_tester' })
    setOccupe(false)
    setTest(erreur ? { ok: false, texte: erreur } : { ok: true, texte: `Connexion réussie : ${data.total} fichier(s) audio trouvé(s) dans le dossier${data.ajoutes ? `, ${data.ajoutes} ajouté(s) aux replays` : ''}.` })
    recharger()
  }

  return (
    <div className="grille-enr">
      <div className="carte pad">
        <h3 style={{ marginBottom: 12 }}>Dossier Google Drive des replays</h3>
        {dejaRegle && !modifier ? (
          <>
            <div className="succes-bloc" style={{ marginTop: 0 }}>
              <Icone nom="coche" />
              <div><strong>Tout est réglé.</strong> Les fichiers déposés dans le dossier Drive apparaissent automatiquement chez les étudiants. Rien à faire ici.</div>
            </div>
            <a className="bouton plein" style={{ marginTop: 12 }} href={reglages.drive_dossier} target="_blank" rel="noreferrer"><Icone nom="nuage" />Ouvrir le dossier Google Drive</a>
            <button className="bouton lien" style={{ marginTop: 10 }} onClick={() => setModifier(true)}>Modifier les réglages</button>
          </>
        ) : (<>
        <label>Lien du dossier Drive
          <input value={dossierDrive} onChange={(e) => setDossierDrive(e.target.value)} placeholder="https://drive.google.com/drive/folders/…" />
          <span className="aide">Dossier du compte isipa.eschool@gmail.com, partagé « Tous les utilisateurs disposant du lien » (Lecteur).</span>
        </label>
        <label>Clé Google (API)
          <input value={cle} onChange={(e) => setCle(e.target.value)} placeholder="AIza…" autoComplete="off" spellCheck={false} />
          <span className="aide">Clé fournie par le responsable du compte de l'école (commence par AIza).</span>
        </label>
        <button className="bouton jaune plein" onClick={enregistrer} disabled={occupe}><Icone nom="coche" />{occupe ? 'Vérification…' : 'Enregistrer et tester'}</button>
        {test && <p className={test.ok ? 'succes' : 'erreur'} style={{ marginTop: 12 }}>{test.texte}</p>}
        </>)}
      </div>
      <div className="carte pad">
        <h3 style={{ marginBottom: 10 }}>Comment ça marche</h3>
        <ol className="etapes">
          <li>Pendant le cours, l'ordinateur de la salle enregistre dans son dossier <strong>E-SCHOOL</strong>.</li>
          <li>Après le cours, déposez les fichiers dans le dossier Google Drive ci-contre.</li>
          <li>L'application les trouve toute seule et les montre aux étudiants de la bonne promotion, avec les signets.</li>
          <li>Après <strong>6 jours</strong>, ils disparaissent de l'application (sauf prolongation) et apparaissent dans « À effacer du Drive ».</li>
        </ol>
        <p className="aide">Les étudiants écoutent et téléchargent directement depuis Google Drive : aucun compte Google n'est nécessaire.</p>
      </div>
    </div>
  )
}
