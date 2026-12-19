import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, appelerFonction } from '../../lib/supabase'
import { dateHeure } from '../../lib/dates'
import { stylePromo } from '../../lib/promotions'
import {
  lienWhatsApp, lienSMS, lienEmail, messageCode, lireCodes, marquerEnvoye, statutCode, etatAcces,
  ouvrirFenetreFiches, remplirFiches,
} from '../../lib/envoi'
import { NOM_APP } from '../../config'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'
import { confirmer, notifier } from '../../composants/Dialogues'

const DUREES = [
  { id: '24h', texte: '24 heures', heures: 24 },
  { id: '48h', texte: '48 heures', heures: 48 },
  { id: '1s', texte: '1 semaine', heures: 24 * 7 },
  { id: '1m', texte: '1 mois', heures: 24 * 30 },
  { id: 'perso', texte: 'Personnalisé' },
  { id: 'indef', texte: "Jusqu'à nouvel ordre" },
]

/**
 * Fiche d'un étudiant (fenêtre) : modifier ses informations, lui envoyer son code,
 * le bloquer pour une durée choisie (sanction), le déconnecter ou le supprimer.
 */
export default function FicheEtudiant({ etudiant: e, promos, filieres, onFermer, onChange, onNouveauCode }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    nom: e.nom_tel_que_fourni, whatsapp: e.whatsapp ?? '', email: e.email ?? '', filiere_id: e.filiere_id ?? '',
  })
  const [vue, setVue] = useState('fiche') // fiche | avertir
  const [prevenu, setPrevenu] = useState(false)
  const [duree, setDuree] = useState('24h')
  const [finPerso, setFinPerso] = useState('')
  const [motif, setMotif] = useState(e.motif_blocage ?? '')
  const [envoi, setEnvoi] = useState(false)

  const filiere = filieres.find((f) => f.id === e.filiere_id)
  const promo = promos.find((p) => p.id === e.promotion_id)
  const acces = etatAcces(e)
  const statut = statutCode(e)
  const nomChange = form.nom.trim() !== e.nom_tel_que_fourni

  async function enregistrer(forcerNom = false) {
    if (!form.nom.trim()) return notifier('Le nom ne peut pas être vide.', 'erreur')
    if (nomChange && !forcerNom) { setVue('avertir'); setPrevenu(false); return }
    const changements = {
      whatsapp: form.whatsapp.trim() || null,
      email: form.email.trim() || null,
    }
    if (nomChange) changements.nom_tel_que_fourni = form.nom.replace(/\s+/g, ' ').trim()
    if (form.filiere_id && Number(form.filiere_id) !== e.filiere_id) changements.filiere_id = Number(form.filiere_id)
    setEnvoi(true)
    const { error } = await supabase.from('etudiants').update(changements).eq('id', e.id)
    setEnvoi(false)
    if (error) return notifier('Modification impossible : ' + error.message, 'erreur')
    notifier('Informations enregistrées.')
    setVue('fiche')
    onChange()
  }

  // ---------------------------------------------------------------- Code d'accès
  async function envoyerCode(canal) {
    const fenetre = canal === 'fiche' ? ouvrirFenetreFiches() : null
    const { codes, erreur } = await lireCodes([e.id])
    if (erreur) { fenetre?.close(); return notifier(erreur, 'erreur') }
    const code = codes[e.id]
    if (!code) {
      fenetre?.close()
      return notifier("Code plus disponible (l'étudiant s'est déjà connecté). Générez un nouveau code si besoin.", 'erreur')
    }
    if (canal === 'fiche') remplirFiches(fenetre, [{ nom: e.nom_tel_que_fourni, filiere: filiere?.nom, code }])
    else {
      const lien = canal === 'whatsapp' ? lienWhatsApp(e.whatsapp, messageCode(e.nom_tel_que_fourni, code)) : lienSMS(e.whatsapp, messageCode(e.nom_tel_que_fourni, code))
      if (!lien) return notifier('Aucun numéro enregistré pour cet étudiant.', 'erreur')
      window.open(lien, '_blank')
    }
    await marquerEnvoye([e.id], canal)
    onChange()
  }

  async function nouveauCode() {
    if (!await confirmer({ titre: 'Générer un nouveau code ?', message: `Pour ${e.nom_tel_que_fourni}. L'ancien code ne fonctionnera plus et l'étudiant sera déconnecté.`, bouton: 'Générer' })) return
    const { data, erreur } = await appelerFonction('gerer-etudiant', { action: 'regenerer', etudiant_id: e.id })
    if (erreur) return notifier(erreur, 'erreur')
    onChange()
    if (onNouveauCode) onNouveauCode({ id: e.id, nom: data.nom, whatsapp: data.whatsapp, email: e.email, code: data.code, filiere_id: e.filiere_id })
  }

  // ---------------------------------------------------------------- Sanction
  async function bloquer() {
    const d = DUREES.find((x) => x.id === duree)
    let changements
    let texte
    if (d.id === 'indef') {
      changements = { actif: false, bloque_jusqu: null, motif_blocage: motif.trim() || null }
      texte = "jusqu'à nouvel ordre"
    } else {
      const fin = d.id === 'perso' ? new Date(finPerso) : new Date(Date.now() + d.heures * 3600 * 1000)
      if (Number.isNaN(fin.getTime()) || fin <= new Date()) return notifier('Choisissez une date de fin dans le futur.', 'erreur')
      changements = { actif: true, bloque_jusqu: fin.toISOString(), motif_blocage: motif.trim() || null }
      texte = `jusqu'au ${dateHeure(fin)}`
    }
    if (!await confirmer({ titre: 'Bloquer cet étudiant ?', message: `${e.nom_tel_que_fourni} n'aura plus accès à l'application ${texte}.`, bouton: 'Bloquer', danger: true })) return
    const { error } = await supabase.from('etudiants').update(changements).eq('id', e.id)
    if (error) return notifier('Blocage impossible : ' + error.message, 'erreur')
    notifier(`Étudiant bloqué ${texte}.`)
    onChange()
  }

  async function debloquer() {
    const { error } = await supabase.from('etudiants').update({ actif: true, bloque_jusqu: null, motif_blocage: null }).eq('id', e.id)
    if (error) return notifier('Déblocage impossible : ' + error.message, 'erreur')
    notifier('Accès rétabli.')
    onChange()
  }

  async function deconnecter() {
    const { erreur } = await appelerFonction('gerer-etudiant', { action: 'deconnecter', etudiant_id: e.id })
    if (erreur) return notifier(erreur, 'erreur')
    notifier('Étudiant déconnecté de tous ses appareils.')
  }

  async function supprimer() {
    if (!await confirmer({ titre: 'Supprimer cet étudiant ?', message: `${e.nom_tel_que_fourni} et tout son historique seront supprimés définitivement.`, bouton: 'Supprimer', danger: true, saisie: 'SUPPRIMER' })) return
    const { erreur } = await appelerFonction('gerer-etudiant', { action: 'supprimer', etudiant_id: e.id })
    if (erreur) return notifier(erreur, 'erreur')
    notifier('Étudiant supprimé.')
    onFermer()
    onChange()
  }

  const messageBlocage = `Bonjour ${e.nom_tel_que_fourni},\n\nVotre accès à ${NOM_APP} est suspendu ${acces.detail || ''}.` +
    (e.motif_blocage ? `\nMotif : ${e.motif_blocage}.` : '') + '\n\nLe chef de section.'
  const messageNom = `Bonjour ${e.nom_tel_que_fourni},\n\nVotre nom dans ${NOM_APP} devient : « ${form.nom.trim()} ».\n` +
    'Utilisez désormais ce nom pour vous connecter, avec votre code habituel.\n\nLe chef de section.'

  // ---------------------------------------------------------------- Vue : avertir avant de changer le nom
  if (vue === 'avertir') {
    return (
      <Modale titre="Changer le nom" onFermer={() => setVue('fiche')}>
        <div className="avertissement" style={{ marginTop: 0 }}>
          <Icone nom="alerte" />
          <span>L'étudiant se connecte avec son nom. Après la modification, il devra taper : <strong>{form.nom.trim()}</strong></span>
        </div>
        <p className="marge"><strong>Avez-vous déjà averti l'étudiant ?</strong></p>
        {!prevenu && (
          <div className="outils">
            <button className="bouton jaune" onClick={() => enregistrer(true)} disabled={envoi}><Icone nom="coche" />Oui, modifier</button>
            <button className="bouton" onClick={() => setPrevenu('non')}>Non</button>
          </div>
        )}
        {prevenu && (
          <>
            <dl className="fiche">
              <dt>WhatsApp / SMS</dt><dd>{e.whatsapp || '—'}</dd>
              <dt>Email</dt><dd>{e.email || '—'}</dd>
            </dl>
            <p className="aide marge">Prévenez-le avec un message déjà rédigé, puis validez :</p>
            <div className="colonne-actions">
              {lienWhatsApp(e.whatsapp, messageNom) && <a className="bouton vert gauche" href={lienWhatsApp(e.whatsapp, messageNom)} target="_blank" rel="noreferrer" onClick={() => setPrevenu('fait')}><Icone nom="message" />Envoyer la modification par WhatsApp</a>}
              {lienSMS(e.whatsapp, messageNom) && <a className="bouton gauche" href={lienSMS(e.whatsapp, messageNom)} onClick={() => setPrevenu('fait')}><Icone nom="bulle" />Envoyer la modification par SMS</a>}
              {lienEmail(e.email, `${NOM_APP} : changement de nom`, messageNom) && <a className="bouton gauche" href={lienEmail(e.email, `${NOM_APP} : changement de nom`, messageNom)} onClick={() => setPrevenu('fait')}><Icone nom="partager" />Envoyer la modification par email</a>}
              {!e.whatsapp && !e.email && <p className="erreur">Aucun contact enregistré pour cet étudiant.</p>}
              <button className="bouton jaune" disabled={prevenu !== 'fait' || envoi} onClick={() => enregistrer(true)}><Icone nom="coche" />L'étudiant est prévenu : enregistrer le nouveau nom</button>
            </div>
          </>
        )}
      </Modale>
    )
  }

  // ---------------------------------------------------------------- Vue principale
  return (
    <Modale titre={e.nom_tel_que_fourni} onFermer={onFermer}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-start', alignContent: 'flex-start', marginBottom: 14, ...stylePromo(promo, promos) }}>
        <span className="pastille promo">{filiere?.nom ?? 'Sans filière'} · {promo?.nom}</span>
        <span className={`pastille ${statut.classe}`}><Icone nom={statut.icone} />{statut.texte}</span>
        {acces.bloque && <span className="pastille rouge"><Icone nom="interdit" />{acces.texte}</span>}
      </div>

      {/* --- Informations --- */}
      <h3 className="marge">Informations</h3>
      <label>Nom complet<input value={form.nom} onChange={(ev) => setForm({ ...form, nom: ev.target.value })} /></label>
      {nomChange && <p className="aide marge" style={{ marginTop: -8 }}>L'étudiant devra se connecter avec ce nouveau nom.</p>}
      <div className="deux-colonnes">
        <label>WhatsApp / téléphone<input type="tel" value={form.whatsapp} placeholder="+243 8xx xxx xxx" onChange={(ev) => setForm({ ...form, whatsapp: ev.target.value })} /></label>
        <label>Email<input type="email" value={form.email} onChange={(ev) => setForm({ ...form, email: ev.target.value })} /></label>
      </div>
      <label>Filière
        <select value={form.filiere_id} onChange={(ev) => setForm({ ...form, filiere_id: ev.target.value })}>
          {!form.filiere_id && <option value="">— Sans filière —</option>}
          {promos.map((p) => (
            <optgroup key={p.id} label={p.nom}>
              {filieres.filter((f) => f.promotion_id === p.id).map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <button className="bouton jaune plein" onClick={() => enregistrer(false)} disabled={envoi}>Enregistrer les modifications</button>
      <p className="aide" style={{ marginTop: 6 }}>Dernière connexion : {dateHeure(e.derniere_connexion)}</p>

      {/* --- Code d'accès --- */}
      <h2>Code d'accès</h2>
      <div className="outils">
        <button className="bouton vert petit" onClick={() => envoyerCode('whatsapp')}><Icone nom="message" taille={16} />WhatsApp</button>
        <button className="bouton petit" onClick={() => envoyerCode('sms')}><Icone nom="bulle" taille={16} />SMS</button>
        <button className="bouton petit" onClick={() => envoyerCode('fiche')}><Icone nom="exporter" taille={16} />Fiche à imprimer</button>
        <button className="bouton petit" onClick={nouveauCode}><Icone nom="cle" taille={16} />Nouveau code</button>
      </div>

      {/* --- Sanction --- */}
      <h2>Sanction</h2>
      {acces.bloque ? (
        <>
          <div className="jour-ferie-info"><Icone nom="interdit" /><span>{acces.texte}{e.motif_blocage ? ` — ${e.motif_blocage}` : ''}</span></div>
          <div className="outils">
            <button className="bouton jaune" onClick={debloquer}><Icone nom="coche" />Débloquer maintenant</button>
            {lienWhatsApp(e.whatsapp, messageBlocage) && <a className="bouton vert" href={lienWhatsApp(e.whatsapp, messageBlocage)} target="_blank" rel="noreferrer"><Icone nom="message" />Prévenir par WhatsApp</a>}
          </div>
        </>
      ) : (
        <>
          <p className="aide marge">Durée du blocage :</p>
          <div className="choix">
            {DUREES.map((d) => <button key={d.id} type="button" className={duree === d.id ? 'actif' : ''} onClick={() => setDuree(d.id)}>{d.texte}</button>)}
          </div>
          {duree === 'perso' && <label>Bloqué jusqu'au<input type="datetime-local" value={finPerso} onChange={(ev) => setFinPerso(ev.target.value)} /></label>}
          <label>Motif (vu par l'étudiant)<input value={motif} onChange={(ev) => setMotif(ev.target.value)} placeholder="Ex. absences répétées" /></label>
          <button className="bouton alerte plein" onClick={bloquer}><Icone nom="interdit" />Bloquer l'accès</button>
        </>
      )}

      {/* --- Autres actions --- */}
      <h2>Autres actions</h2>
      <div className="colonne-actions">
        <button className="bouton gauche bleu" onClick={() => { onFermer(); navigate(`/chef/messages?etudiant=${e.id}`) }}><Icone nom="bulle" />Message dans l'application</button>
        {lienWhatsApp(e.whatsapp, '') && <a className="bouton gauche" href={lienWhatsApp(e.whatsapp, `Bonjour ${e.nom_tel_que_fourni},\n`)} target="_blank" rel="noreferrer"><Icone nom="message" />Écrire sur WhatsApp</a>}
        <button className="bouton gauche" onClick={deconnecter}><Icone nom="alimentation" />Déconnecter de tous les appareils</button>
        <button className="bouton gauche danger" onClick={supprimer}><Icone nom="corbeille" />Supprimer définitivement</button>
      </div>
    </Modale>
  )
}
