import Icone from './Icone'
import { videosPour, marquerVue, estVue } from '../lib/videos'

const base = import.meta.env.BASE_URL

/** Grande carte bien visible en bas de l'accueil */
export function CarteAide({ role, onOuvrir }) {
  const n = videosPour(role).length
  return (
    <button className="carte-aide" onClick={onOuvrir}>
      <span className="ca-icone"><Icone nom="lecture" /></span>
      <span>
        <strong>Assistance vidéo</strong>
        <small>{role === 'chef' ? `${n} vidéos pour tout apprendre pas à pas` : "Apprenez à utiliser l'application en quelques minutes"}</small>
      </span>
      <Icone nom="droite" />
    </button>
  )
}

/** Page des vidéos d'aide */
export default function AssistanceVideo({ role }) {
  const liste = videosPour(role)
  return (
    <div className="cascade">
      {liste.map((v) => (
        <article key={v.id} className="carte video-aide">
          {v.fichier ? (
            <video controls playsInline preload="none" poster={v.affiche ? base + v.affiche : undefined}
              src={base + v.fichier} onPlay={() => marquerVue(v.id)} />
          ) : (
            <div className="va-bientot">
              <Icone nom="lecture" />
              <strong>Vidéo bientôt disponible</strong>
            </div>
          )}
          <div className="va-corps">
            <strong><span className="va-num">{v.numero}</span>{v.titre}</strong>
            <p>{v.resume}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="pastille bleue"><Icone nom="horloge" />{v.duree}</span>
              {estVue(v.id) && <span className="pastille verte"><Icone nom="coche" />Déjà regardée</span>}
              {v.fichier && (
                <a className="bouton petit" href={base + v.fichier} download><Icone nom="telecharger" taille={16} />Télécharger</a>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
