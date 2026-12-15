import { useCallback, useEffect, useState } from 'react'
import { Navigate, useOutletContext } from 'react-router-dom'
import { appelerFonction } from '../../lib/supabase'
import { dateHeure } from '../../lib/dates'
import { lienWhatsApp, adresseApplication } from '../../lib/whatsapp'
import { NOM_APP } from '../../config'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'
import { confirmer, notifier } from '../../composants/Dialogues'

// Gestion des chefs de section — RÉSERVÉE AU CHEF PRINCIPAL (V1.5).
// Un nouveau chef reçoit un mot de passe PROVISOIRE qu'il remplace lui-même à sa 1re connexion.
export default function Chefs() {
  const { principal } = useOutletContext() ?? {}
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
  useEffect(() => { if (principal) charger() }, [charger, principal])

  if (!principal) return <Navigate to="/chef/tableau" replace />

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
    if (!await confirmer({ titre: 'Nouveau mot de passe provisoire ?', message: `Pour ${c.email}. Son mot de passe actuel ne fonctionnera plus.`, bouton: 'Confirmer' })) return
    const { data, erreur: err } = await appelerFonction('gerer-etudiant', { action: 'chef_reinitialiser', chef_id: c.id })
    if (err) return setErreur(err)
    setResultat(data)
    charger()
  }

  async function retirer(c) {
    if (!await confirmer({ titre: 'Retirer ce chef de section ?', message: `${c.email} perdra immédiatement l'accès et son compte sera supprimé.`, bouton: 'Retirer', danger: true, saisie: 'SUPPRIMER' })) return
    const { erreur: err } = await appelerFonction('gerer-etudiant', { action: 'chef_retirer', chef_id: c.id })
    if (err) return setErreur(err)
    charger()
  }

  const lienConnexion = adresseApplication() + '#/chef/connexion'
  const message = resultat && (
    `Bonjour,\n\nVotre compte chef de section ${NOM_APP} est prêt.\n\n` +
    `- Adresse : ${lienConnexion}\n- Email : ${resultat.email}\n- Mot de passe provisoire : ${resultat.mot_de_passe_provisoire}\n\n` +
    `À la première connexion, l'application vous demandera de choisir votre propre mot de passe (12 caractères minimum).`
  )

  return (
    <>
      <div className="titre-vue">
        <div><h1>Chefs de section</h1><p className="sous">Page visible uniquement par le chef de section principal</p></div>
      </div>
      {erreur && <p className="erreur marge" role="alert">{erreur}</p>}

      <div className="cascade">
        {chefs.map((c) => (
          <div key={c.id} className="carte ligne">
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
              <span className="avatar">{c.email.slice(0, 2)}</span>
              <div style={{ minWidth: 0 }}>
                <strong style={{ wordBreak: 'break-all' }}>{c.email}</strong>{' '}
                {c.principal && <span className="pastille bleue"><Icone nom="bouclier" />Principal</span>}{' '}
                {c.moi && <span className="pastille jaune">Vous</span>}
                <p className="aide" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  {c.mot_de_passe_provisoire
                    ? <span className="pastille grise"><Icone nom="sablier" />Mot de passe provisoire</span>
                    : <span className="pastille verte"><Icone nom="coche" />Mot de passe personnel</span>}
                  Dernière connexion : {dateHeure(c.derniere_connexion)}
                </p>
              </div>
            </div>
            {!c.principal && (
              <div className="actions">
                <button className="bouton petit" onClick={() => reinitialiser(c)}><Icone nom="cle" taille={16} />Mot de passe oublié</button>
                <button className="bouton petit danger" onClick={() => retirer(c)}><Icone nom="corbeille" taille={16} />Retirer</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <form className="carte pad" onSubmit={ajouter} style={{ marginTop: 16, maxWidth: 560 }}>
        <h2 style={{ marginTop: 0 }}>Ajouter un chef de section</h2>
        <label>Email du nouveau chef de section
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="exemple@gmail.com" />
          <span className="aide">Une adresse qui n'est pas déjà utilisée dans ORÉA orbit. Il aura les mêmes droits que vous, sauf cette page.</span>
        </label>
        <button className="bouton jaune plein" disabled={envoi}><Icone nom="plus" epais={2.4} />{envoi ? 'Création…' : 'Créer le compte'}</button>
      </form>

      {resultat && (
        <Modale titre="Compte prêt" onFermer={() => setResultat(null)}>
          <p className="marge">Transmettez ces informations au chef de section :</p>
          <dl className="fiche">
            <dt>Adresse</dt><dd>{lienConnexion}</dd>
            <dt>Email</dt><dd>{resultat.email}</dd>
            <dt>Mot de passe provisoire</dt><dd><span className="code">{resultat.mot_de_passe_provisoire}</span></dd>
          </dl>
          <div className="avertissement">
            <Icone nom="alerte" />
            <span>Ce mot de passe provisoire n'est affiché qu'une fois. À sa première connexion, le chef de section choisira son propre mot de passe : vous ne le connaîtrez pas.</span>
          </div>
          <label>Envoyer par WhatsApp (facultatif)
            <input type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+243 8xx xxx xxx" />
          </label>
          <div className="colonne-actions">
            {lienWhatsApp(whatsapp, message) &&
              <a className="bouton vert" href={lienWhatsApp(whatsapp, message)} target="_blank" rel="noreferrer"><Icone nom="message" />Envoyer sur WhatsApp</a>}
            <button className="bouton" onClick={() => navigator.clipboard?.writeText(message)}><Icone nom="copier" />Copier le message</button>
            <button className="bouton jaune" onClick={() => setResultat(null)}>Terminé</button>
          </div>
        </Modale>
      )}
    </>
  )
}
