import { useState } from 'react'
import Modale from '../../composants/Modale'
import { lienWhatsApp, messageCode } from '../../lib/whatsapp'
import { telechargerCSV } from '../../lib/csv'
import { dateISO } from '../../lib/dates'

/**
 * Affiche les codes qui viennent d'être générés.
 * Ils ne sont visibles qu'ICI : le serveur ne garde qu'une empreinte.
 */
export default function CodesGeneres({ resultats, nomPromotion, filieres = [], onFermer }) {
  const nomFiliere = (id) => filieres.find((f) => f.id === Number(id))?.nom ?? ''
  const [envoyes, setEnvoyes] = useState({})
  const [exporte, setExporte] = useState(false)
  const reussis = resultats.filter((r) => r.code)
  const echecs = resultats.filter((r) => !r.code)

  function exporter() {
    telechargerCSV(
      `codes-${(nomPromotion || 'etudiants').replace(/\s+/g, '-')}-${dateISO()}.csv`,
      ['Nom', 'Filière', 'Code', 'WhatsApp', 'Email'],
      reussis.map((r) => [r.nom, nomFiliere(r.filiere_id) || nomPromotion || '', r.code, r.whatsapp ?? '', r.email ?? ''])
    )
    setExporte(true)
  }

  function fermer() {
    if (!exporte && reussis.length > 0 &&
      !window.confirm('Les codes ne seront plus jamais affichés. Avez-vous bien exporté ou envoyé tous les codes ?')) return
    onFermer()
  }

  return (
    <Modale titre={`Codes générés (${reussis.length})`} onFermer={fermer} large>
      <div className="carte alerte">
        ⚠ Ces codes ne seront <strong>plus jamais affichés</strong>. Exportez-les ou envoyez-les maintenant.
        Le fichier exporté contient des codes personnels : gardez-le en lieu sûr et ne le mettez jamais sur GitHub.
      </div>
      {reussis.length > 0 && (
        <button className="bouton principal" onClick={exporter}>⬇ Exporter les codes (CSV / Excel)</button>
      )}
      {echecs.length > 0 && (
        <div className="carte alerte">
          {echecs.length} ligne(s) non enregistrée(s) :
          <ul>{echecs.map((r, i) => <li key={i}>{r.nom} — {r.erreur}</li>)}</ul>
        </div>
      )}
      <table className="tableau">
        <thead><tr><th>Nom</th><th>Filière</th><th>Code</th><th>Envoi</th></tr></thead>
        <tbody>
          {reussis.map((r, i) => {
            const lien = lienWhatsApp(r.whatsapp, messageCode(r.nom, r.code))
            return (
              <tr key={i} className={envoyes[i] ? 'envoye' : ''}>
                <td>{r.nom}</td>
                <td className="aide">{nomFiliere(r.filiere_id)}</td>
                <td><code className="code">{r.code}</code></td>
                <td>
                  {lien
                    ? <a className="bouton petit whatsapp" href={lien} target="_blank" rel="noreferrer"
                        onClick={() => setEnvoyes((e) => ({ ...e, [i]: true }))}>
                        {envoyes[i] ? '✓ Renvoyer' : 'WhatsApp'}
                      </a>
                    : <span className="aide">Pas de numéro</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <button className="bouton plein" onClick={fermer}>Terminé</button>
    </Modale>
  )
}
