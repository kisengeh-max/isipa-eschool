import { useState } from 'react'
import Modale from '../../composants/Modale'
import Icone from '../../composants/Icone'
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
      {reussis.length > 0 && (
        <div className="avertissement">
          <Icone nom="alerte" />
          <span>Ces codes ne seront <strong>plus jamais affichés</strong>. Exportez-les ou envoyez-les maintenant.
            Le fichier exporté contient des codes personnels : gardez-le en lieu sûr, jamais sur GitHub.</span>
        </div>
      )}
      {echecs.length > 0 && (
        <div className="avertissement">
          <Icone nom="alerte" />
          <span>{echecs.length} ligne(s) non enregistrée(s) : {echecs.slice(0, 6).map((r) => `${r.nom} (${r.erreur})`).join(', ')}{echecs.length > 6 ? '…' : ''}</span>
        </div>
      )}
      {reussis.length > 0 && (
        <table className="tableau">
          <thead><tr><th>Nom</th><th>Filière</th><th>Code</th><th /></tr></thead>
          <tbody>
            {reussis.map((r, i) => {
              const lien = lienWhatsApp(r.whatsapp, messageCode(r.nom, r.code))
              return (
                <tr key={i} className={envoyes[i] ? 'envoye' : ''}>
                  <td className="nom">{r.nom}</td>
                  <td><span className="sous">{nomFiliere(r.filiere_id)}</span></td>
                  <td className="code nowrap">{r.code}</td>
                  <td>
                    {lien
                      ? <a className="bouton vert petit" href={lien} target="_blank" rel="noreferrer" onClick={() => setEnvoyes((e) => ({ ...e, [i]: true }))}>
                          <Icone nom={envoyes[i] ? 'coche' : 'message'} taille={16} />{envoyes[i] ? 'Renvoyer' : 'WhatsApp'}
                        </a>
                      : <span className="sous">Pas de numéro</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <div className="outils" style={{ marginTop: 16, marginBottom: 0 }}>
        {reussis.length > 0 && <button className="bouton bleu" onClick={exporter}><Icone nom="exporter" />Exporter les codes</button>}
        <button className="bouton" onClick={fermer}>Terminé</button>
      </div>
    </Modale>
  )
}
