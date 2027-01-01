import AssistanceVideo from '../../composants/AssistanceVideo'

export default function Aide() {
  return (
    <>
      <div className="titre-vue">
        <div>
          <h1>Assistance vidéo</h1>
          <p className="sous">Tout pour utiliser ISIPA E-SCHOOL, pas à pas. Regardez-les dans l'ordre.</p>
        </div>
      </div>
      <div style={{ maxWidth: 560 }}><AssistanceVideo role="chef" /></div>
    </>
  )
}
