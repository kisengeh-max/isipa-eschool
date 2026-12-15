import { useState } from 'react'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'
import { lienWhatsApp, lienSMS, messageCode, marquerEnvoye } from '../../lib/envoi'
import { telechargerCSV } from '../../lib/csv'
import { dateISO } from '../../lib/dates'

/**
 * Résultat d'une création de comptes (ajout, import, nouveau code).
 * Depuis la V1.6, les codes restent disponibles (« Envoyer les codes ») jusqu'à la 1re connexion de chaque étudiant.
 */
export default function CodesGeneres({ resultats, nomPromotion, filieres = [], onFermer, onEnvoyerTous }) {
  const nomFiliere = (id) => filieres.find((f) => f.id === Number(id))?.nom ?? ''
  const [envoyes, setEnvoyes] = useState({})
  const reussis = resultats.filter((r) => r.code)
  const echecs = resultats.filter((r) => !r.code)

  function exporter() {
    telechargerCSV(
      `codes-${(nomPromotion || 'etudiants').replace(/\s+/g, '-')}-${dateISO()}.csv`,
      ['Nom', 'Filière', 'Code', 'WhatsApp', 'Email'],
      reussis.map((r) => [r.nom, nomFiliere(r.filiere_id) || nomPromotion || '', r.code, r.whatsapp ?? '', r.email ?? ''])
    )
  }

  const noter = (i, r, canal) => { setEnvoyes((e) => ({ ...e, [i]: true })); if (r.id) marquerEnvoye([r.id], canal) }

  return (
    <Modale titre={`${reussis.length} compte(s) créé(s)`} onFermer={onFermer} large>
      {reussis.length > 0 && (
        <p className="aide marge">
          Les codes restent disponibles dans « Envoyer les codes » jusqu'à la première connexion de chaque étudiant.
          Le fichier exporté contient des codes personnels : gardez-le en lieu sûr, jamais sur GitHub.
        </p>
      )}
      {echecs.length > 0 && (
        <div className="avertissement">
          <Icone nom="alerte" />
          <span>{echecs.length} ligne(s) non enregistrée(s) : {echecs.slice(0, 6).map((r) => `${r.nom} (${r.erreur})`).join(', ')}{echecs.length > 6 ? '…' : ''}</span>
        </div>
      )}
      {reussis.length > 0 && reussis.length <= 30 && (
        <table className="tableau">
          <thead><tr><th>Nom</th><th>Filière</th><th>Code</th><th /></tr></thead>
          <tbody>
            {reussis.map((r, i) => {
              const msg = messageCode(r.nom, r.code)
              return (
                <tr key={i} className={envoyes[i] ? 'envoye' : ''}>
                  <td className="nom">{r.nom}</td>
                  <td><span className="sous">{nomFiliere(r.filiere_id)}</span></td>
                  <td className="code nowrap">{r.code}</td>
                  <td className="nowrap">
                    {lienWhatsApp(r.whatsapp, msg)
                      ? <>
                          <a className="bouton vert petit" href={lienWhatsApp(r.whatsapp, msg)} target="_blank" rel="noreferrer" onClick={() => noter(i, r, 'whatsapp')}><Icone nom="message" taille={16} />WhatsApp</a>{' '}
                          <a className="bouton petit" href={lienSMS(r.whatsapp, msg)} onClick={() => noter(i, r, 'sms')}><Icone nom="bulle" taille={16} />SMS</a>
                        </>
                      : <span className="sous">Pas de numéro</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <div className="outils" style={{ marginTop: 16, marginBottom: 0 }}>
        {reussis.length > 0 && onEnvoyerTous && <button className="bouton jaune" onClick={onEnvoyerTous}><Icone nom="message" />Envoyer les codes en masse</button>}
        {reussis.length > 0 && <button className="bouton" onClick={exporter}><Icone nom="exporter" />Exporter (CSV)</button>}
        <button className="bouton" onClick={onFermer}>Terminé</button>
      </div>
    </Modale>
  )
}
