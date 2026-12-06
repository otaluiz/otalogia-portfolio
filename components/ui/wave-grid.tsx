import { useEffect, useRef } from 'react'

interface WaveGridProps {
  colorBase?: string
  colorHigh?: string
  className?: string
}

function parseHexRgb(hex: string): [number, number, number] {
  let clean = hex.trim().replace(/^#/, '')
  if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
  const n = /^[0-9a-f]{6}$/i.test(clean) ? parseInt(clean, 16) : 0x171126
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * Lightweight Canvas 2D interactive 3D wave pillar grid.
 * Preserves the dark-indigo to caldera-ember wave aesthetic with zero WebGL contexts
 * and zero Three.js bundle cost. Pauses completely when off-screen.
 */
export default function WaveGrid({
  colorBase = '#171126',
  colorHigh = '#fc5000',
  className = '',
}: WaveGridProps) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = hostRef.current
    if (!el) return

    const canvas = document.createElement('canvas')
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.display = 'block'
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    el.appendChild(canvas)

    const baseRgb = parseHexRgb(colorBase)
    const highRgb = parseHexRgb(colorHigh)
    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)')

    let width = 0
    let height = 0
    let dpr = 1
    let isMobile = window.innerWidth < 768
    let cols = isMobile ? 10 : 16
    let rows = isMobile ? 10 : 16

    let mx = 0
    let my = 0
    let lmx = 0
    let lmy = 0

    interface Ripple {
      gx: number
      gz: number
      age: number
      strength: number
    }
    const ripples: Ripple[] = [{ gx: 0.25, gz: -0.2, age: 0.4, strength: 1 }]
    let timeSinceMove = 0
    let randomTimer = 0

    const resize = (w: number, h: number) => {
      width = Math.round(w)
      height = Math.round(h)
      if (!width || !height) return
      isMobile = window.innerWidth < 768
      cols = isMobile ? 10 : 16
      rows = isMobile ? 10 : 16
      dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.25)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    }

    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect
      if (cr) resize(cr.width, cr.height)
    })
    ro.observe(el)

    let visible = false
    let raf = 0
    let lastNow = performance.now()
    let lastDraw = 0

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMq.matches || !visible) return
      const rect = el.getBoundingClientRect()
      if (
        e.clientX < rect.left - 80 ||
        e.clientX > rect.right + 80 ||
        e.clientY < rect.top - 80 ||
        e.clientY > rect.bottom + 80
      ) {
        return
      }
      mx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
      my = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1
      if (ripples.length >= 10) ripples.shift()
      ripples.push({ gx: mx * 0.7, gz: my * 0.7, age: 0, strength: 1.0 })
      timeSinceMove = 0
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })

    const drawFrame = (now: number) => {
      if (!width || !height) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const cx = width * 0.52 + lmx * 18
      const cy = height * 0.56 + lmy * 12
      const scaleX = width * 0.78
      const scaleY = height * 0.62
      const cellW = (scaleX / cols) * 0.86
      const cellH = (scaleY / rows) * 0.56
      const tSec = now * 0.001

      for (let rz = 0; rz < rows; rz++) {
        const nz = (rz / (rows - 1)) * 2 - 1
        for (let rx = 0; rx < cols; rx++) {
          const nx = (rx / (cols - 1)) * 2 - 1

          let hVal = 0.14 + 0.12 * Math.sin(nx * 2.8 + tSec * 1.1) * Math.cos(nz * 2.4 - tSec * 0.8)
          for (let k = 0; k < ripples.length; k++) {
            const rp = ripples[k]
            const dist = Math.hypot(nx - rp.gx, nz - rp.gz)
            const waveFront = rp.age * 0.55
            const band = Math.exp(-Math.pow((dist - waveFront) * 4.2, 2))
            const fade = Math.max(0, 1 - rp.age / 4.0)
            hVal += band * fade * rp.strength * 0.75
          }

          const clamped = Math.max(0, Math.min(1, hVal))
          const depthFactor = 0.78 + ((nz + 1) * 0.5) * 0.34
          const sx = cx + (nx * scaleX * 0.5 + nz * 0.08 * scaleX) * depthFactor
          const sy = cy + (nz * scaleY * 0.44 - lmy * 6 * nz) * depthFactor
          const lift = clamped * Math.min(46, height * 0.11)
          const bw = cellW * depthFactor
          const bh = Math.max(6, cellH * depthFactor + lift * 0.65)

          const r = Math.round(baseRgb[0] + (highRgb[0] - baseRgb[0]) * clamped)
          const g = Math.round(baseRgb[1] + (highRgb[1] - baseRgb[1]) * clamped)
          const b = Math.round(baseRgb[2] + (highRgb[2] - baseRgb[2]) * clamped)

          // Pillar front/body
          ctx.fillStyle = `rgba(${Math.round(r * 0.68)}, ${Math.round(g * 0.68)}, ${Math.round(b * 0.68)}, ${0.55 + clamped * 0.35})`
          ctx.fillRect(sx - bw * 0.5, sy - lift, bw, bh)

          // Lit top cap
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
          ctx.fillRect(sx - bw * 0.5, sy - lift - Math.max(3, cellH * 0.45), bw, Math.max(3, cellH * 0.45))
        }
      }
    }

    const step = (now: number) => {
      raf = 0
      if (!visible || document.hidden) return

      const minInterval = isMobile ? 60 : 33
      if (now - lastDraw >= minInterval) {
        const dt = Math.min((now - lastNow) / 1000, 0.06)
        lastNow = now
        lastDraw = now

        if (!reducedMq.matches) {
          lmx += (mx - lmx) * 0.06
          lmy += (my - lmy) * 0.06
          for (let i = ripples.length - 1; i >= 0; i--) {
            ripples[i].age += dt
            if (ripples[i].age > 4.0) ripples.splice(i, 1)
          }
          timeSinceMove += dt
          if (timeSinceMove > 2.2) {
            randomTimer += dt
            if (randomTimer >= 1.6) {
              randomTimer = 0
              if (ripples.length >= 10) ripples.shift()
              ripples.push({
                gx: (Math.random() - 0.5) * 1.1,
                gz: (Math.random() - 0.5) * 1.1,
                age: 0,
                strength: 0.75 + Math.random() * 0.25,
              })
            }
          }
        }

        drawFrame(now)
      }

      if (!reducedMq.matches) {
        raf = requestAnimationFrame(step)
      }
    }

    let startTimer = 0
    const start = () => {
      if (reducedMq.matches) {
        requestAnimationFrame(() => drawFrame(performance.now()))
        return
      }
      if (!raf && !startTimer && visible && !document.hidden) {
        startTimer = window.setTimeout(() => {
          startTimer = 0
          if (!raf && visible && !document.hidden && !reducedMq.matches) {
            lastNow = performance.now()
            raf = requestAnimationFrame(step)
          }
        }, 150)
      }
    }

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting
        if (visible) start()
        else {
          if (startTimer) { clearTimeout(startTimer); startTimer = 0 }
          if (raf) {
            cancelAnimationFrame(raf)
            raf = 0
          }
        }
      },
      { rootMargin: '80px' }
    )
    io.observe(el)

    const onVis = () => {
      if (document.hidden) {
        if (startTimer) { clearTimeout(startTimer); startTimer = 0 }
        if (raf) {
          cancelAnimationFrame(raf)
          raf = 0
        }
      } else if (visible) {
        start()
      }
    }
    document.addEventListener('visibilitychange', onVis)

    const onReducedChange = () => {
      if (reducedMq.matches) {
        if (startTimer) { clearTimeout(startTimer); startTimer = 0 }
        if (raf) {
          cancelAnimationFrame(raf)
          raf = 0
        }
        drawFrame(performance.now())
      } else if (visible) {
        start()
      }
    }
    reducedMq.addEventListener('change', onReducedChange)

    return () => {
      if (startTimer) clearTimeout(startTimer)
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', onVis)
      reducedMq.removeEventListener('change', onReducedChange)
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas)
    }
  }, [colorBase, colorHigh])

  return (
    <div
      ref={hostRef}
      className={`wave-grid-container w-full h-full relative overflow-hidden select-none ${className}`}
      aria-hidden="true"
    />
  )
}
