import { useEffect, useRef } from 'react'

/**
 * Fond animé : lueurs bleues et jaunes + « rivière » de lignes fines qui ondulent.
 * Dessiné par le navigateur (aucune image) ; 30 images/s maximum, en pause quand l'application est cachée.
 */
const RIVIERES = [
  { cy: 0.32, ampl: 44, ecart: 110, n: 80, vit: 0.5, freq: 0.008, phase: 0 },
  { cy: 0.84, ampl: 30, ecart: 72, n: 50, vit: -0.38, freq: 0.011, phase: 2.1 },
]

export default function Fond() {
  const canvas = useRef(null)

  useEffect(() => {
    const c = canvas.current
    const ctx = c.getContext('2d')
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, raf = 0, dernier = 0

    const taille = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2)
      W = window.innerWidth; H = window.innerHeight
      c.width = W * d; c.height = H * d
      ctx.setTransform(d, 0, 0, d, 0, 0)
    }

    const dessiner = (t) => {
      ctx.clearRect(0, 0, W, H)
      const sombre = document.documentElement.dataset.theme === 'sombre'
      ctx.globalCompositeOperation = sombre ? 'lighter' : 'source-over'
      for (const r of RIVIERES) {
        const g = ctx.createLinearGradient(0, 0, W, 0)
        if (sombre) {
          g.addColorStop(0, 'rgba(31,123,255,0)'); g.addColorStop(0.35, 'rgba(31,123,255,.55)')
          g.addColorStop(0.65, 'rgba(254,230,5,.5)'); g.addColorStop(1, 'rgba(254,230,5,0)')
        } else {
          g.addColorStop(0, 'rgba(0,71,216,.05)'); g.addColorStop(0.35, 'rgba(0,71,216,.95)')
          g.addColorStop(0.65, 'rgba(255,176,0,1)'); g.addColorStop(1, 'rgba(255,176,0,.05)')
        }
        ctx.strokeStyle = g
        ctx.lineWidth = sombre ? 0.9 : 1
        const pas = W > 900 ? 10 : 6
        for (let i = 0; i < r.n; i++) {
          const f = i / (r.n - 1)
          ctx.globalAlpha = (sombre ? 0.75 : 0.5) * (0.25 + 0.75 * Math.sin(f * Math.PI))
          ctx.beginPath()
          for (let x = -10; x <= W + 10; x += pas) {
            const torsion = Math.sin(x * 0.005 + t * r.vit * 0.5 + r.phase)
            const y = r.cy * H
              + Math.sin(x * r.freq + t * r.vit + r.phase + f * 0.9) * r.ampl
              + Math.sin(x * r.freq * 1.9 - t * r.vit * 0.7 + f * 2.2) * r.ampl * 0.35
              + (f - 0.5) * r.ecart * torsion
            if (x <= -10) ctx.moveTo(x, y); else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
    }

    const boucle = (ms) => {
      if (ms - dernier > 33 && !document.hidden) { dessiner(ms / 1000); dernier = ms }
      raf = requestAnimationFrame(boucle)
    }

    taille()
    window.addEventListener('resize', taille)
    const redessiner = () => { if (reduit) dessiner(0) }
    window.addEventListener('theme', redessiner)
    if (reduit) dessiner(0); else raf = requestAnimationFrame(boucle)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', taille)
      window.removeEventListener('theme', redessiner)
    }
  }, [])

  return (
    <div className="fond" aria-hidden="true">
      <span className="lueur l1" /><span className="lueur l2" /><span className="lueur l3" /><span className="lueur l4" />
      <canvas ref={canvas} />
    </div>
  )
}
