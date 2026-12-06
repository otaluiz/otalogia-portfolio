"use client"

import * as React from "react"
import type { HalftoneOptions } from "@/components/ui/halftone-canvas"

export interface HalftoneTextProps {
  /** Text to render in interactive halftone dots */
  text: string
  /** Base rest color of dots. Defaults to obsidian "#070607" */
  ink?: string
  /** Warming color when displaced by pointer. Defaults to caldera ember "#fc5000" */
  warm?: string
  /** Distance between dot centers in px. Defaults to 4.5 for crisp display typography */
  dotGap?: number
  /** Pointer interaction push radius in px. Defaults to 70 */
  radius?: number
  /** Fine grain overlay over dots, 0–1. Defaults to 0.25 */
  grain?: number
  /** Enable mouse physics and shockwave. Defaults to true */
  interactive?: boolean
  /** Additional container classes */
  className?: string
  /** Font family override if needed */
  fontFamily?: string
  /** Optional style override */
  style?: React.CSSProperties
}

export default function HalftoneText({
  text,
  ink = "#070607",
  warm = "#fc5000",
  dotGap = 4.5,
  radius = 70,
  grain = 0.2,
  interactive = true,
  className = "",
  fontFamily,
  style,
}: HalftoneTextProps) {
  const rootRef = React.useRef<HTMLSpanElement | null>(null)
  const ghostRef = React.useRef<HTMLSpanElement | null>(null)
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const [canvasReady, setCanvasReady] = React.useState(false)

  const opts = React.useRef<HalftoneOptions>({ text, ink, warm, dotGap, radius, grain, interactive, fontFamily })
  opts.current = { text, ink, warm, dotGap, radius, grain, interactive, fontFamily }

  const key = [text, ink, warm, dotGap, radius, grain, interactive, fontFamily].join("|")

  React.useEffect(() => {
    const root = rootRef.current
    const ghost = ghostRef.current
    const canvas = canvasRef.current
    if (!root || !ghost || !canvas) return

    // On mobile viewports CSS renders the solid text directly and never loads canvas halftone engine.
    if (window.innerWidth <= 680) {
      setCanvasReady(false)
      return
    }

    let cancelled = false
    let cleanup: (() => void) | undefined

    import("@/components/ui/halftone-canvas").then(({ mountHalftoneCanvas }) => {
      if (cancelled) return
      cleanup = mountHalftoneCanvas(root, ghost, canvas, () => opts.current, setCanvasReady)
    })

    return () => {
      cancelled = true
      cleanup?.()
    }
  }, [key])

  return (
    <span
      ref={rootRef}
      data-ready={canvasReady ? "true" : undefined}
      className={`halftone-text-root relative inline-block align-baseline select-none overflow-visible ${className}`}
      style={style}
    >
      {/* Screen reader text for complete accessibility */}
      <span className="sr-only">{text}</span>

      {/* Solid DOM text remains visible until halftone canvas finishes painting asynchronously */}
      <span
        ref={ghostRef}
        className="halftone-text-label block whitespace-nowrap pointer-events-none select-none"
        style={{ color: ink }}
        aria-hidden="true"
      >
        {text}
      </span>

      {/* Interactive 2D Halftone canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute pointer-events-auto block max-w-none"
        style={{ touchAction: "none" }}
      />
    </span>
  )
}
