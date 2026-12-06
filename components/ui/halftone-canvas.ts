import { hwfHex, hwfRadius, hwfStep, hwfWarmth } from "@/components/ui/halftone-wordmark-footer"

export interface HalftoneOptions {
  text: string
  ink: string
  warm: string
  dotGap: number
  radius: number
  grain: number
  interactive: boolean
  fontFamily?: string
}

let sharedGrainTile: HTMLCanvasElement | null = null
function getGrainTile(): HTMLCanvasElement | null {
  if (sharedGrainTile) return sharedGrainTile
  const tile = document.createElement("canvas")
  tile.width = 64
  tile.height = 64
  const g = tile.getContext("2d")
  if (!g) return null
  const id = g.createImageData(64, 64)
  for (let i = 0; i < id.data.length; i += 4) {
    const v = Math.random() * 255
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v
    id.data[i + 3] = Math.random() < 0.5 ? 0 : 255
  }
  g.putImageData(id, 0, 0)
  sharedGrainTile = tile
  return sharedGrainTile
}

const initQueue: Array<() => void> = []
let queueScheduled = false
function enqueueInit(task: () => void) {
  initQueue.push(task)
  if (queueScheduled) return
  queueScheduled = true
  const drainOne = () => {
    queueScheduled = false
    const next = initQueue.shift()
    if (next) next()
    if (initQueue.length > 0) {
      queueScheduled = true
      requestAnimationFrame(drainOne)
    }
  }
  requestAnimationFrame(drainOne)
}

export function mountHalftoneCanvas(
  root: HTMLSpanElement,
  ghost: HTMLSpanElement,
  canvas: HTMLCanvasElement,
  getOpts: () => HalftoneOptions,
  onReady: (ready: boolean) => void
) {
  const ctx = canvas.getContext("2d")
  if (!ctx) return () => {}

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  let w = 0
  let h = 0
  let totalW = 0
  let totalH = 0
  let padX = 16
  let padY = 28
  let dpr = 1
  let px = -1e5
  let py = -1e5
  let raf = 0
  let visible = true
  let awake = false
  let ring = { x: 0, y: 0, t: -1 }
  let alive = true
  let idleHandle = 0

  let dots = new Float32Array(0)
  let count = 0
  let grainPattern: CanvasPattern | null = null

  const initialOpts = getOpts()
  const inkRgb = hwfHex(initialOpts.ink) || [7, 6, 7]
  const warmRgb = hwfHex(initialOpts.warm) || [252, 80, 0]

  const layout = () => {
    if (window.innerWidth <= 680) {
      onReady(false)
      return
    }
    const o = getOpts()
    const rect = ghost.getBoundingClientRect()
    w = Math.max(1, Math.round(rect.width))
    h = Math.max(1, Math.round(rect.height))
    dpr = Math.min(window.devicePixelRatio || 1, 1.5)

    padX = 20
    padY = Math.max(32, Math.round(h * 0.45))
    totalW = w + padX * 2
    totalH = h + padY * 2

    canvas.width = Math.round(totalW * dpr)
    canvas.height = Math.round(totalH * dpr)
    canvas.style.top = `-${padY}px`
    canvas.style.left = `-${padX}px`
    canvas.style.width = `${totalW}px`
    canvas.style.height = `${totalH}px`

    const cs = window.getComputedStyle(ghost)
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${o.fontFamily || cs.fontFamily}`

    const mask = document.createElement("canvas")
    mask.width = totalW
    mask.height = totalH
    const m = mask.getContext("2d", { willReadFrequently: true })
    if (!m) return

    m.font = font
    m.letterSpacing = cs.letterSpacing
    m.textBaseline = "middle"
    m.textAlign = "left"
    m.fillStyle = "#000"
    m.fillText(o.text, padX, padY + h / 2)

    const img = m.getImageData(0, 0, totalW, totalH).data
    const gap = Math.max(3, o.dotGap)
    const cols = Math.ceil(totalW / gap)
    const rows = Math.ceil(totalH / gap)
    const tmp: number[] = []

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        let sum = 0
        for (let sy = 0; sy < 2; sy++) {
          for (let sx = 0; sx < 2; sx++) {
            const x = Math.min(totalW - 1, Math.floor(gx * gap + ((sx + 0.5) * gap) / 2))
            const y = Math.min(totalH - 1, Math.floor(gy * gap + ((sy + 0.5) * gap) / 2))
            sum += img[(y * totalW + x) * 4 + 3]
          }
        }
        const cov = sum / (4 * 255)
        if (cov < 0.05) continue
        const hx = gx * gap + gap / 2
        const hy = gy * gap + gap / 2
        tmp.push(hx, hy, 0, 0, hx, hy, hwfRadius(cov, gap))
      }
    }

    dots = new Float32Array(tmp)
    count = tmp.length / 7

    if (o.grain > 0 && !grainPattern) {
      const tile = getGrainTile()
      if (tile) grainPattern = ctx.createPattern(tile, "repeat")
    }
    awake = true
  }

  const draw = (now: number) => {
    if (count === 0) return
    const o = getOpts()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, totalW, totalH)

    const r = o.interactive && !reduced ? Math.max(0, o.radius) : 0
    const ringAge = ring.t < 0 ? 1e9 : now - ring.t
    const ringR = ringAge * 0.95
    let moving = false

    const warmed: number[] = []
    ctx.fillStyle = o.ink
    ctx.beginPath()

    for (let i = 0; i < count; i++) {
      const j = i * 7
      let x = dots[j]
      let y = dots[j + 1]
      let vx = dots[j + 2]
      let vy = dots[j + 3]
      const hx = dots[j + 4]
      const hy = dots[j + 5]
      const rad = dots[j + 6]

      if (!reduced && (ringAge < 850 || px > -1e4 || x !== hx || y !== hy || vx !== 0 || vy !== 0)) {
        if (ringAge < 850) {
          const dx = hx - ring.x
          const dy = hy - ring.y
          const d = Math.sqrt(dx * dx + dy * dy) + 0.001
          const band = 1 - Math.min(1, Math.abs(d - ringR) / 24)
          if (band > 0) {
            const f = band * 3.6 * (1 - ringAge / 850)
            vx += (dx / d) * f
            vy += (dy / d) * f
          }
        }

        const s = hwfStep(x, y, vx, vy, hx, hy, px, py, r)
        x = s[0]
        y = s[1]
        vx = s[2]
        vy = s[3]

        if (Math.abs(vx) + Math.abs(vy) > 0.02 || Math.abs(x - hx) + Math.abs(y - hy) > 0.05) {
          moving = true
        } else {
          x = hx
          y = hy
          vx = 0
          vy = 0
        }

        dots[j] = x
        dots[j + 1] = y
        dots[j + 2] = vx
        dots[j + 3] = vy
      }

      const k = x === hx && y === hy ? 0 : hwfWarmth(x, y, hx, hy, 26)
      if (k > 0.02) {
        warmed.push(x, y, rad, k)
      } else {
        ctx.moveTo(x + rad, y)
        ctx.arc(x, y, rad, 0, 6.2832)
      }
    }
    ctx.fill()

    for (let i = 0; i < warmed.length; i += 4) {
      const k = warmed[i + 3]
      ctx.fillStyle = `rgb(${Math.round(inkRgb[0] + (warmRgb[0] - inkRgb[0]) * k)}, ${Math.round(
        inkRgb[1] + (warmRgb[1] - inkRgb[1]) * k
      )}, ${Math.round(inkRgb[2] + (warmRgb[2] - inkRgb[2]) * k)})`
      ctx.beginPath()
      ctx.arc(warmed[i], warmed[i + 1], warmed[i + 2], 0, 6.2832)
      ctx.fill()
    }

    if (grainPattern && o.grain > 0) {
      ctx.globalAlpha = Math.min(1, o.grain) * 0.08
      ctx.globalCompositeOperation = "overlay"
      ctx.fillStyle = grainPattern
      ctx.fillRect(0, 0, totalW, totalH)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = "source-over"
    }

    awake = moving || ringAge < 850 || px > -1e4
  }

  const loop = (now: number) => {
    raf = 0
    if (!visible) return
    draw(now)
    if (awake) raf = requestAnimationFrame(loop)
  }

  const wake = () => {
    awake = true
    if (!raf && visible && count > 0) raf = requestAnimationFrame(loop)
  }

  const toLocal = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect()
    return [e.clientX - b.left, e.clientY - b.top]
  }

  const onMove = (e: PointerEvent) => {
    if (!getOpts().interactive) return
    const p = toLocal(e)
    px = p[0]
    py = p[1]
    wake()
  }

  const onLeave = () => {
    px = -1e5
    py = -1e5
    wake()
  }

  const onDown = (e: PointerEvent) => {
    if (!getOpts().interactive || reduced) return
    const p = toLocal(e)
    ring = { x: p[0], y: p[1], t: performance.now() }
    wake()
  }

  const init = () => {
    if (!alive || window.innerWidth <= 680) return
    enqueueInit(() => {
      if (!alive || window.innerWidth <= 680) return
      layout()
      draw(performance.now())
      if (count > 0) onReady(true)
    })
  }

  const fontsReady = document.fonts?.ready ?? Promise.resolve()
  fontsReady.then(() => {
    if (!alive) return
    const win: Window = window
    if (typeof win.requestIdleCallback === "function") {
      idleHandle = win.requestIdleCallback(init, { timeout: 600 })
    } else {
      idleHandle = win.setTimeout(init, 60)
    }
  })

  root.addEventListener("pointermove", onMove)
  root.addEventListener("pointerleave", onLeave)
  root.addEventListener("pointerdown", onDown)

  const ro = new ResizeObserver(() => {
    if (window.innerWidth <= 680) {
      onReady(false)
      return
    }
    if (count > 0) {
      layout()
      draw(performance.now())
    }
  })
  ro.observe(ghost)

  const io = new IntersectionObserver((entries) => {
    visible = entries[0] ? entries[0].isIntersecting : true
    if (visible && count > 0) wake()
  })
  io.observe(root)

  return () => {
    alive = false
    cancelAnimationFrame(raf)
    const win: Window = window
    if (typeof win.cancelIdleCallback === "function" && idleHandle) {
      win.cancelIdleCallback(idleHandle)
    } else if (idleHandle) {
      win.clearTimeout(idleHandle)
    }
    ro.disconnect()
    io.disconnect()
    root.removeEventListener("pointermove", onMove)
    root.removeEventListener("pointerleave", onLeave)
    root.removeEventListener("pointerdown", onDown)
  }
}
