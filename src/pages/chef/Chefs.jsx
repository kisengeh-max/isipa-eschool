import { useCallback, useEffect, useState } from 'react'
import { appelerFonction } from '../../lib/supabase'
import { dateHeure } from '../../lib/dates'
import { lienWhatsApp, adresseApplication } from '../../lib/whatsapp'
import { NOM_APP } from '../../config'
import Modale from '../../composants/Modale'

// Gestion des chefs de section : mêmes droits pour tous.
// Un nouveau chef reçoit un mot de passe PROVISOIRE qu'il remplace lui-même à sa 1re connexion.
export default function Chefs() {
  const [chefs, setChefs] = useState([])
  const [email, setEmail] = useState('')
  const [resultat, setResultat] = useState(null) // { email, mot_de_passe_provisoire }
  const [whatsapp, setWhatsapp] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const charger = useCallback(async () => {
    const { data, erreur: err } = await appelerFonction('gerer-etudiant', { action: 'chef_lister' })
    if (err) return setErreur(err)
    setChefs(data.chefs)
  }, [])
  useEffect(() => { charger() }, [charger])

  async function ajouter(e) {
    e.preventDefault()
    setErreur('')
    setEnvoi(true)
    const { data, erreur: err } = await appelerFonction('gerer-etudiant', { action: 'chef_ajouter', email })
    setEnvoi(false)
    if (err) return setErreur(err)
    setEmail('')
    setResultat(data)
    charger()
  }

  async function reinitialiser(c) {
    if (!window.confirm(`Donner un nouveau mot de passe provisoire à ${c.email} ?\nSon mot de passe actuel ne fonctionnera plus.`)) return
    const { data, erreur: err } = await appelerFonction('gerer-etudiant', { action: 'chef_reinitialiser', chef_id: c.id })
    if (err) return setErreur(err)
    setResultat(data)
    charger()
  }

  async function retirer(c) {
    if (!window.confirm(`Retirer ${c.email} ?\nSon compte sera supprimé et il perdra immédiatement l'accès.`)) return
    const { erreur: err } = await appelerFonction('gerer-etudiant', { action: 'chef_retirer', chef_id: c.id })
    if (err) return setErreur(err)
    charger()
  }

  const lienConnexion = adresseApplication() + '#/chef/connexion'
  const message = resultat && (
    `Bonjour,\n\nVotre compte chef de section ${NOM_APP} est prêt.\n\n` +
    `• Adresse : ${lienConnexion}\n• Email : ${resultat.email}\n• Mot de passe provisoire : ${resultat.mot_de_passe_provisoire}\n\n` +
    `À la première connexion, l'application vous demandera de choisir votre propre mot de passe.`
  )

  return (
    <>
      <h1>Chefs de section</h1>
      <p className="aide">Tous les chefs de section ont exactement les mêmes droits.</p>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}

      {chefs.map((c) => (
        <div key={c.id} className="carte ligne-cours">
          <div>
            <strong>{c.email}</strong>{c.moi && <span className="pastille" style={{ marginLeft: 8 }}>Vous</span>}
            <p className="aide">
              {c.mot_de_passe_provisoire ? '⏳ Mot de passe provisoire (pas encore remplacé)' : '✓ Mot de passe personnel'}
              {' · '}Dernière connexion : {dateHeure(c.derniere_connexion)}
            </p>
          </div>
          {!c.moi && (
            <div className="actions">
              <button className="bouton petit" onClick={() => reinitialiser(c)}>Mot de passe oublié</button>
              <button className="bouton petit danger" onClick={() => retirer(c)}>Retirer</button>
            </div>
          )}
        </div>
      ))}

      <form className="carte" onSubmit={ajouter}>
        <h2>Ajouter un chef de section</h2>
        <label>Email du nouveau chef de section
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="exemple@gmail.com" />
          <span className="aide">Une adresse qui n'est pas déjà utilisée dans ORÉA orbit.</span>
        </label>
        <button className="bouton principal plein" disabled={envoi}>{envoi ? 'Création…' : 'Créer le compte'}</button>
      </form>

      {resultat && (
        <Modale titre="Compte prêt" onFermer={() => setResultat(null)}>
          <p>Transmettez ces informations au chef de section :</p>
          <dl className="fiche">
            <dt>Adresse</dt><dd>{lienConnexion}</dd>
            <dt>Email</dt><dd>{resultat.email}</dd>
            <dt>Mot de passe provisoire</dt><dd><code className="code">{resultat.mot_de_passe_provisoire}</code></dd>
          </dl>
          <div className="carte alerte">
            Ce mot de passe provisoire n'est affiché qu'une fois. À sa première connexion, le chef de section
            choisira son propre mot de passe : vous ne le connaîtrez pas.
          </div>
          <label>Envoyer par WhatsApp (facultatif)
            <input type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+243 8xx xxx xxx" />
          </label>
          <div className="actions-colonne">
            {lienWhatsApp(whatsapp, message) &&
              <a className="bouton whatsapp" href={lienWhatsApp(whatsapp, message)} target="_blank" rel="noreferrer">Envoyer sur WhatsApp</a>}
            <button className="bouton" onClick={() => navigator.clipboard?.writeText(message)}>Copier le message</button>
            <button className="bouton principal" onClick={() => setResultat(null)}>Terminé</button>
          </div>
        </Modale>
      )}
    </>
  )
}
