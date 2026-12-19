import { useEffect, useRef, useState } from 'react'
import Icone from './Icone'
import { sourceLecture, lirePosition, ecrirePosition, horloge } from '../lib/replays'
import { LOGO } from '../config'

const VITESSES = [1, 1.25, 1.5, 1.75, 2, 0.75]
const lireVitesse = () => { try { return Number(localStorage.getItem('isipa-vitesse')) || 1 } catch { return 1 } }

/*
 * Lecteur des replays : lecture / pause, reculer / avancer de 15 s, vitesse, signets,
 * reprise automatique là où l'étudiant s'était arrêté, commandes sur l'écran verrouillé.
 */
export default function LecteurAudio({ replay, cle, onFermer, onSuivante, enLigne = true }) {
  const audio = useRef(null)
  const [src, setSrc] = useState(null)
  const [local, setLocal] = useState(false)
  const [lecture, setLecture] = useState(false)
  const [position, setPosition] = useState(0)
  const [duree, setDuree] = useState(replay.duree || 0)
  const [vitesse, setVitesse] = useState(lireVitesse)
  const [attente, setAttente] = useState(true)
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [fini, setFini] = useState(false)
  const derniereSauvegarde = useRef(0)

  // 1. Source : fichier du téléphone si téléchargé, sinon Google Drive
  useEffect(() => {
    let url = null
    let annule = false
    setErreur(''); setFini(false); setAttente(true); setPosition(0); setDuree(replay.duree || 0)
    sourceLecture(replay.drive_id, cle).then((s) => {
      if (annule) { if (s.local) URL.revokeObjectURL(s.url); return }
      if (!s.local && !navigator.onLine) {
        setErreur('Pas de connexion. Téléchargez ce cours (bouton « Télécharger ») pour l\'écouter sans Internet.')
        setAttente(false)
        return
      }
      if (s.local) url = s.url
      setLocal(s.local)
      setSrc(s.url)
    })
    return () => { annule = true; if (url) URL.revokeObjectURL(url) }
  }, [replay.drive_id, cle, replay.duree])

  // 2. Commandes sur l'écran verrouillé / casque Bluetooth
  useEffect(() => {
    const ms = navigator.mediaSession
    if (!ms || !window.MediaMetadata) return
    ms.metadata = new window.MediaMetadata({
      title: replay.titre + (replay.nb_parties > 1 ? ` — partie ${replay.partie}` : ''),
      artist: replay.enseignant || 'ISIPA E-SCHOOL',
      album: 'Replays ISIPA E-SCHOOL',
      artwork: [{ src: LOGO, sizes: '512x512', type: 'image/png' }],
    })
    const a = () => audio.current
    const actions = {
      play: () => a()?.play(), pause: () => a()?.pause(),
      seekbackward: () => deplacer(-15), seekforward: () => deplacer(15),
    }
    for (const [k, f] of Object.entries(actions)) { try { ms.setActionHandler(k, f) } catch { /* non pris en charge */ } }
    return () => { for (const k of Object.keys(actions)) { try { ms.setActionHandler(k, null) } catch { /* ignoré */ } } }
  }, [replay]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { audio.current?.pause() }, [])

  function surMetadonnees() {
    const a = audio.current
    const d = isFinite(a.duration) && a.duration > 0 ? a.duration : (replay.duree || 0)
    setDuree(d)
    a.playbackRate = vitesse
    const pos = lirePosition(replay.drive_id)
    if (pos > 5 && (!d || pos < d - 10)) {
      a.currentTime = pos
      setInfo(`Reprise à ${horloge(pos)}`)
      setTimeout(() => setInfo(''), 3500)
    }
    setAttente(false)
    a.play().catch(() => { /* lecture automatique refusée : l'étudiant appuie sur lecture */ })
  }

  function surTemps() {
    const t = audio.current.currentTime
    setPosition(t)
    if (Math.abs(t - derniereSauvegarde.current) >= 5) {
      derniereSauvegarde.current = t
      ecrirePosition(replay.drive_id, t)
    }
  }

  function surErreur() {
    setAttente(false)
    const ok = document.createElement('audio').canPlayType('audio/webm; codecs="opus"')
    setErreur(ok ? (local || navigator.onLine ? 'Lecture impossible. Réessayez dans un instant.' : 'Pas de connexion Internet.')
      : 'Ce téléphone ne sait pas lire ce format audio. Mettez à jour le navigateur (Chrome conseillé).')
  }

  function deplacer(ecart) {
    const a = audio.current
    if (!a) return
    a.currentTime = Math.max(0, Math.min((duree || a.duration || 0), a.currentTime + ecart))
  }

  function aller(s) {
    const a = audio.current
    if (!a) return
    a.currentTime = s
    if (a.paused) a.play().catch(() => {})
  }

  function changerVitesse() {
    const v = VITESSES[(VITESSES.indexOf(vitesse) + 1) % VITESSES.length]
    setVitesse(v)
    if (audio.current) audio.current.playbackRate = v
    try { localStorage.setItem('isipa-vitesse', String(v)) } catch { /* ignoré */ }
  }

  const basculer = () => { const a = audio.current; if (!a) return; if (a.paused) a.play().catch(() => {}); else a.pause() }
  const signets = replay.signets ?? []
  const pct = duree ? Math.min(100, (position / duree) * 100) : 0

  return (
    <div className="lecteur entree" role="region" aria-label="Lecteur du replay">
      {src && (
        <audio ref={audio} src={src} preload="metadata"
          onLoadedMetadata={surMetadonnees} onTimeUpdate={surTemps} onError={surErreur}
          onPlay={() => setLecture(true)} onPause={() => { setLecture(false); ecrirePosition(replay.drive_id, audio.current?.currentTime || 0) }}
          onWaiting={() => setAttente(true)} onPlaying={() => setAttente(false)}
          onEnded={() => { setFini(true); ecrirePosition(replay.drive_id, 0) }} />
      )}
      <div className="lecteur-tete">
        <div className="lecteur-titre">
          <strong>{replay.titre}</strong>
          <small>
            {replay.nb_parties > 1 ? `Partie ${replay.partie} / ${replay.nb_parties} · ` : ''}
            {local ? 'Sur le téléphone' : 'En ligne'}{info ? ` · ${info}` : ''}
          </small>
        </div>
        <button className="icone-bouton transparent" onClick={onFermer} aria-label="Fermer le lecteur"><Icone nom="fermer" epais={2.4} /></button>
      </div>

      {erreur ? <p className="lecteur-erreur"><Icone nom="alerte" />{erreur}</p> : (
        <>
          <div className="lecteur-piste">
            <input type="range" min={0} max={Math.max(1, Math.floor(duree))} step={1} value={Math.floor(position)}
              onChange={(e) => aller(Number(e.target.value))} aria-label="Position dans le cours"
              style={{ '--pct': `${pct}%` }} disabled={!duree} />
            {duree > 0 && signets.map((s) => (
              <i key={s.seconde + s.libelle} className="marque-signet" style={{ left: `${Math.min(100, (s.seconde / duree) * 100)}%` }} title={s.libelle} />
            ))}
          </div>
          <div className="lecteur-temps"><span>{horloge(position)}</span><span>{duree ? horloge(duree) : '--:--'}</span></div>
          <div className="lecteur-commandes">
            <button className="lecteur-vitesse" onClick={changerVitesse} aria-label="Vitesse de lecture">×{String(vitesse).replace('.', ',')}</button>
            <button className="icone-bouton transparent grand" onClick={() => deplacer(-15)} aria-label="Reculer de 15 secondes"><Icone nom="recul" /><span className="quinze">15</span></button>
            <button className="lecteur-lecture" onClick={basculer} aria-label={lecture ? 'Pause' : 'Lecture'} disabled={!src}>
              {attente && !lecture ? <span className="tourne" /> : <Icone nom={lecture ? 'pause' : 'lecture'} taille={30} />}
            </button>
            <button className="icone-bouton transparent grand" onClick={() => deplacer(15)} aria-label="Avancer de 15 secondes"><Icone nom="avance" /><span className="quinze">15</span></button>
            {onSuivante && replay.partie < replay.nb_parties
              ? <button className="lecteur-vitesse" onClick={onSuivante} aria-label="Partie suivante"><Icone nom="droite" taille={16} /></button>
              : <span style={{ width: 48 }} />}
          </div>
          {fini && onSuivante && replay.partie < replay.nb_parties && (
            <button className="bouton jaune plein" style={{ marginTop: 10 }} onClick={onSuivante}><Icone nom="lecture" />Écouter la partie {replay.partie + 1}</button>
          )}
          {signets.length > 0 && (
            <div className="lecteur-signets">
              {signets.map((s) => (
                <button key={s.seconde + s.libelle} onClick={() => aller(s.seconde)}>
                  <Icone nom="signet" taille={14} /><b>{horloge(s.seconde)}</b>{s.libelle}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
