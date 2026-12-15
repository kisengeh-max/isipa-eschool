import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Modale from './Modale'
import Icone from './Icone'

/*
 * Fenêtres de confirmation et notifications au style E-SCHOOL
 * (remplacent les petites fenêtres grises du navigateur).
 *
 *   if (await confirmer({ titre, message, bouton: 'Supprimer', danger: true, saisie: 'SUPPRIMER' })) { … }
 *   notifier('Étudiant ajouté.')            notifier('Échec…', 'erreur')
 */
let ecouteurConfirmation = null
let ecouteurNotification = null

export function confirmer(options) {
  return new Promise((resoudre) => {
    if (!ecouteurConfirmation) return resoudre(window.confirm(options.message || options.titre))
    ecouteurConfirmation({ ...options, resoudre })
  })
}

export function notifier(texte, type = 'succes') {
  if (ecouteurNotification) ecouteurNotification({ id: Math.random(), texte, type })
}

export default function Dialogues() {
  const [demande, setDemande] = useState(null)
  const [saisie, setSaisie] = useState('')
  const [notes, setNotes] = useState([])

  useEffect(() => {
    ecouteurConfirmation = (d) => { setSaisie(''); setDemande(d) }
    ecouteurNotification = (n) => {
      setNotes((l) => [...l.slice(-2), n])
      setTimeout(() => setNotes((l) => l.filter((x) => x.id !== n.id)), 4000)
    }
    return () => { ecouteurConfirmation = null; ecouteurNotification = null }
  }, [])

  const repondre = (oui) => { demande?.resoudre(oui); setDemande(null) }
  const bloque = demande?.saisie && saisie.trim().toUpperCase() !== demande.saisie

  return (
    <>
      {demande && (
        <Modale titre={demande.titre || 'Confirmation'} onFermer={() => repondre(false)}>
          {demande.danger && (
            <div className="avertissement" style={{ marginTop: 0 }}>
              <Icone nom="alerte" />
              <span>{demande.saisie ? 'Cette action est irréversible.' : 'Attention.'}</span>
            </div>
          )}
          {demande.message && <p style={{ whiteSpace: 'pre-line', marginBottom: 14 }}>{demande.message}</p>}
          {demande.saisie && (
            <label>Pour confirmer, écrivez <strong>{demande.saisie}</strong>
              <input value={saisie} onChange={(e) => setSaisie(e.target.value)} autoFocus autoCapitalize="characters" placeholder={demande.saisie} />
            </label>
          )}
          <div className="outils" style={{ marginBottom: 0, justifyContent: 'flex-end' }}>
            <button className="bouton" onClick={() => repondre(false)}>Annuler</button>
            <button className={`bouton ${demande.danger ? 'rouge-plein' : 'jaune'}`} disabled={bloque} onClick={() => repondre(true)} autoFocus={!demande.saisie}>
              {demande.bouton || 'Confirmer'}
            </button>
          </div>
        </Modale>
      )}
      {createPortal(<div className="notifications" aria-live="polite">
        {notes.map((n) => (
          <div key={n.id} className={`notification ${n.type}`}>
            <Icone nom={n.type === 'erreur' ? 'alerte' : 'coche'} />{n.texte}
          </div>
        ))}
      </div>, document.body)}
    </>
  )
}
