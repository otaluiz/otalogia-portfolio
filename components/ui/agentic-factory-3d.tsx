'use client'
import { useEffect, useRef } from 'react'
import type { StationId } from '@/lib/machine-scene'
import '@/styles/machine.css'

export type AgenticFactory3DProps = {
  height?: number | string
  className?: string
  embed?: boolean
  onStation?: (id: StationId) => void
  onReady?: () => void
}

export default function AgenticFactory3D({
  height = 'clamp(460px, 60vw, 760px)',
  className = '',
  embed = false,
  onStation,
  onReady,
}: AgenticFactory3DProps) {
  const root = useRef<HTMLDivElement>(null)
  const handlers = useRef({ onStation, onReady })
  useEffect(() => {
    handlers.current = { onStation, onReady }
  }, [onStation, onReady])

  useEffect(() => {
    const el = root.current
    if (!el) return
    let cleanup: (() => void) | undefined
    let cancelled = false
    let started = false

    const boot = () => {
      if (started || cancelled) return
      started = true
      Promise.all([import('@/lib/machine-scene'), document.fonts.ready]).then(([{ initMachineScene }]) => {
        if (cancelled) return
        try {
          cleanup = initMachineScene(el, getComputedStyle(el).fontFamily, {
            embedded: embed,
            onStation: (id) => handlers.current.onStation?.(id),
            onReady: () => handlers.current.onReady?.(),
          })
        } catch {
          const errEl = el.querySelector<HTMLElement>('[data-error]')
          const loadEl = el.querySelector<HTMLElement>('[data-loading]')
          if (errEl) errEl.hidden = false
          if (loadEl) loadEl.hidden = true
        }
      })
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect()
          boot()
        }
      },
      { rootMargin: '400px' }
    )
    io.observe(el)

    return () => {
      cancelled = true
      io.disconnect()
      cleanup?.()
    }
  }, [embed])

  return (
    <div ref={root} className={`process-machine ${className}`}>
      <div className="process-machine-header">
        <div>
          <strong>OPERAÇÃO CONECTADA</strong>
          <span>01 Dados → 02 IA → 03 Sistemas → 04 Integrações → 05 Resultados</span>
        </div>
        <span data-status>Preparando processo</span>
      </div>
      <div className="process-controls">
        <div role="group" aria-label="Acompanhamento do processo">
          <button type="button" data-mode="order" aria-pressed="true">
            Acompanhar processo
          </button>
          <button type="button" data-follow-steps aria-pressed="false" disabled>
            Acompanhar etapas
          </button>
          <button type="button" data-play aria-pressed="false">
            Pausar
          </button>
        </div>
      </div>
      <div
        className="process-viewport"
        data-viewport
        style={{ height }}
        role="img"
        aria-label="Cinco estações em sequência: banco de dados, processador de IA, servidores, hub de integrações e painel de indicadores. Uma esteira mecânica transporta um produto em um circuito oval, passando pelas cinco estações em ordem. Ele se transforma em dados, análise, sistema, integração e indicadores."
      >
        <p className="process-loading" data-loading>
          Preparando a operação 3D…
        </p>
        <div className="process-error" data-error hidden role="status">
          A visualização 3D está indisponível neste navegador. As cinco etapas continuam descritas nos botões acima.
        </div>
      </div>
      <div className="process-live">
        <span data-step>01 / Dados</span>
        <strong data-product>Dados recebidos</strong>
        <span>Arraste para girar</span>
        <p className="process-function" data-function aria-live="polite" aria-atomic="true">
          Organiza e conecta dados
        </p>
        <div className="process-track">
          <i data-progress />
        </div>
      </div>
    </div>
  )
}
