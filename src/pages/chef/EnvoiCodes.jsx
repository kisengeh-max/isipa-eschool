import { useEffect, useMemo, useState } from 'react'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'
import { notifier } from '../../composants/Dialogues'
import {
  lienWhatsApp, lienSMS, messageCode, lireCodes, marquerEnvoye, statutCode, ouvrirFenetreFiches, remplirFiches,
} from '../../lib/envoi'

/**
 * Envoi des codes en masse (V1.6)
 *  - WhatsApp ou SMS : une FILE d'envoi. « Envoyer au suivant » ouvre l'application avec le message déjà rédigé ;
 *    on appuie sur Envoyer, on revient, on passe au suivant. (Messages individuels : la limite de transfert
 *    de WhatsApp ne s'applique pas.)
 *  - Fiches : coupons à imprimer et à distribuer en classe (gratuit, sans réseau).
 * Seuls les étudiants pas encore connectés ont un code disponible.
 */
export default function EnvoiCodes({ etudiants, titre, filieres, onFermer, onChange }) {
  const [codes, setCodes] = useState(null)
  const [erreur, setErreur] = useState('')
  const [canal, setCanal] = useState('whatsapp')
  const [nonEnvoyes, setNonEnvoyes] = useState(true)
  const [position, setPosition] = useState(0)
  const [envoyes, setEnvoyes] = useState({})

  const cle = etudiants.map((e) => e.id).join(',')
  useEffect(() => {
    lireCodes(cle ? cle.split(',') : []).then(({ codes: c, erreur: err }) => {
      if (err) setErreur(err)
      setCodes(c || {})
    })
  }, [cle])

  const nomFiliere = (id) => filieres.find((f) => f.id === id)?.nom ?? ''
  const avecCode = useMemo(() => etudiants.filter((e) => codes?.[e.id]), [etudiants, codes])
  const connectes = etudiants.filter((e) => e.derniere_connexion).length
  const candidats = useMemo(() => avecCode
    .filter((e) => !nonEnvoyes || (!e.code_envoye_le && !envoyes[e.id]))
    .filter((e) => canal === 'fiche' || e.whatsapp)
    .sort((a, b) => a.nom_tel_que_fourni.localeCompare(b.nom_tel_que_fourni, 'fr')),
  [avecCode, nonEnvoyes, envoyes, canal])
  const sansNumero = avecCode.filter((e) => !e.whatsapp).length
  const courant = candidats[Math.min(position, candidats.length - 1)]

  useEffect(() => { setPosition(0) }, [canal, nonEnvoyes])

  async function envoyerCourant() {
    if (!courant) return
    const message = messageCode(courant.nom_tel_que_fourni, codes[courant.id])
    const lien = canal === 'whatsapp' ? lienWhatsApp(courant.whatsapp, message) : lienSMS(courant.whatsapp, message)
    if (!lien) return notifier('Numéro invalide.', 'erreur')
    window.open(lien, '_blank')
    setEnvoyes((x) => ({ ...x, [courant.id]: true }))
    await marquerEnvoye([courant.id], canal)
    // si on n'affiche que les non-envoyés, le suivant prend automatiquement la place
    if (!nonEnvoyes) setPosition((p) => p + 1)
  }

  async function imprimer() {
    if (!candidats.length) return
    const fenetre = ouvrirFenetreFiches()
    remplirFiches(fenetre, candidats.map((e) => ({ nom: e.nom_tel_que_fourni, filiere: nomFiliere(e.filiere_id), code: codes[e.id] })))
    await marquerEnvoye(candidats.map((e) => e.id), 'fiche')
    setEnvoyes((x) => ({ ...x, ...Object.fromEntries(candidats.map((e) => [e.id, true])) }))
    notifier(`${candidats.length} fiche(s) prête(s) à imprimer.`)
  }

  const faits = Object.keys(envoyes).length
  const total = faits + (canal === 'fiche' ? 0 : candidats.length)

  return (
    <Modale titre={`Envoyer les codes — ${titre}`} onFermer={() => { if (Object.keys(envoyes).length) onChange?.(); onFermer() }} large>
      {codes === null && <p className="aide">Chargement des codes…</p>}
      {erreur && <p className="erreur marge">{erreur}</p>}
      {codes !== null && (
        <>
          <div className="grille-stats">
            <div><strong>{avecCode.length}</strong><span className="aide">codes disponibles</span></div>
            <div><strong>{avecCode.filter((e) => !e.code_envoye_le && !envoyes[e.id]).length}</strong><span className="aide">pas encore envoyés</span></div>
            <div><strong>{connectes}</strong><span className="aide">déjà connectés</span></div>
          </div>

          <div className="onglets">
            <button className={canal === 'whatsapp' ? 'actif' : ''} onClick={() => setCanal('whatsapp')}>WhatsApp</button>
            <button className={canal === 'sms' ? 'actif' : ''} onClick={() => setCanal('sms')}>SMS</button>
            <button className={canal === 'fiche' ? 'actif' : ''} onClick={() => setCanal('fiche')}>Fiches à imprimer</button>
          </div>
          <label className="case"><input type="checkbox" checked={nonEnvoyes} onChange={(ev) => setNonEnvoyes(ev.target.checked)} />Seulement les codes pas encore envoyés</label>

          {canal !== 'fiche' && (
            <>
              {sansNumero > 0 && <p className="aide marge">{sansNumero} étudiant(s) sans numéro : utilisez les fiches à imprimer pour eux.</p>}
              {candidats.length === 0 ? (
                <div className="carte vide"><Icone nom="coche" /><div>Aucun code à envoyer {canal === 'whatsapp' ? 'par WhatsApp' : 'par SMS'}.</div></div>
              ) : (
                <>
                  <div className="progression-envoi"><div style={{ width: `${total ? (faits / total) * 100 : 0}%` }} /></div>
                  <button className={`bouton plein ${canal === 'whatsapp' ? 'vert' : 'jaune'}`} style={{ minHeight: 56, fontSize: '1.05rem' }} onClick={envoyerCourant}>
                    <Icone nom={canal === 'whatsapp' ? 'message' : 'bulle'} />Envoyer à {courant?.nom_tel_que_fourni}
                  </button>
                  <p className="aide centre" style={{ margin: '8px 0 12px' }}>
                    {canal === 'whatsapp' ? 'WhatsApp' : 'Messages'} s'ouvre avec le message prêt : appuyez sur Envoyer, puis revenez ici pour le suivant.
                  </p>
                  <div className="file-envoi">
                    {candidats.map((e, i) => (
                      <div key={e.id} className={`ligne-envoi ${e === courant ? 'courant' : ''}`} onClick={() => setPosition(i)} style={{ cursor: 'pointer' }}>
                        <span className="sous" style={{ minWidth: 28 }}>{i + 1}</span>
                        <div className="qui"><strong>{e.nom_tel_que_fourni}</strong><span className="aide">{nomFiliere(e.filiere_id)} · {e.whatsapp}</span></div>
                        {envoyes[e.id] ? <span className="pastille verte"><Icone nom="coche" />Envoyé</span> : <span className={`pastille ${statutCode(e).classe}`}>{statutCode(e).texte}</span>}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {canal === 'whatsapp' && (
                <p className="aide" style={{ marginTop: 10 }}>
                  Conseil : utilisez le numéro WhatsApp de l'institut, envoyez une filière à la fois et demandez aux étudiants d'enregistrer ce numéro.
                  WhatsApp peut suspendre un numéro qui écrit très vite à des centaines d'inconnus.
                </p>
              )}
            </>
          )}

          {canal === 'fiche' && (
            <>
              <p className="marge">Une feuille A4 de coupons à découper (nom, filière, code, adresse de l'application), à distribuer en classe.</p>
              <button className="bouton jaune plein" disabled={!candidats.length} onClick={imprimer}><Icone nom="exporter" />Imprimer {candidats.length} fiche(s)</button>
            </>
          )}
        </>
      )}
    </Modale>
  )
}
