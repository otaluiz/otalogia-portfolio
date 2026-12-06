import { Component, createContext, lazy, Suspense, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '@/hooks/use-reduced-motion'

const WebglProvider = lazy(() =>
  import('@/components/atelier/webgl-provider/webgl-provider').then((module) => ({
    default: module.WebglProvider,
  }))
)
const WebglEnabled = createContext(false)
export const useAtelierWebgl = () => useContext(WebglEnabled)

class EffectsBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export default function AtelierEffects({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const [supported, setSupported] = useState(false)
  const [near, setNear] = useState(false)
  const [inView, setInView] = useState(false)
  const clipId = useId()
  const clip = useRef<SVGClipPathElement>(null)

  useEffect(() => {
    if (reduced) return
    const projects = document.getElementById('projetos')
    const portrait = document.querySelector('.pixel-portrait')
    const targets = [projects, portrait].filter((el): el is Element => Boolean(el))
    if (targets.length === 0) return

    const visibleSet = new Set<Element>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visibleSet.add(entry.target)
          else visibleSet.delete(entry.target)
        }
        const anyVisible = visibleSet.size > 0
        setInView(anyVisible)
        if (anyVisible) setNear(true)
      },
      { rootMargin: '350px' }
    )
    targets.forEach((t) => io.observe(t))
    return () => io.disconnect()
  }, [reduced])

  useEffect(() => {
    if (!near || reduced) return
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    setSupported(Boolean(gl))
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }, [near, reduced])

  const enabled = supported && !reduced && near

  useEffect(() => {
    if (!enabled) return
    let raf = 0
    const cachedRadii = new WeakMap<Element, string>()

    const refreshRadii = () => {
      for (const rect of clip.current?.children ?? []) {
        const selector = rect.getAttribute('data-target')
        const target = selector ? document.querySelector(selector) : null
        if (target) {
          const rx = getComputedStyle(target).borderTopLeftRadius
          cachedRadii.set(rect, rx)
          rect.setAttribute('rx', rx)
        }
      }
    }

    const measure = () => {
      raf = 0
      for (const rect of clip.current?.children ?? []) {
        const selector = rect.getAttribute('data-target')
        const target = selector ? document.querySelector(selector) : null
        const bounds = target?.getBoundingClientRect()
        rect.setAttribute('x', String(bounds?.left ?? 0))
        rect.setAttribute('y', String(bounds?.top ?? 0))
        rect.setAttribute('width', String(bounds?.width ?? 0))
        rect.setAttribute('height', String(bounds?.height ?? 0))
        if (target && !cachedRadii.has(rect)) {
          const rx = getComputedStyle(target).borderTopLeftRadius
          cachedRadii.set(rect, rx)
          rect.setAttribute('rx', rx)
        }
      }
    }

    const scheduleMeasure = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }

    const onResize = () => {
      refreshRadii()
      scheduleMeasure()
    }

    const observer = new ResizeObserver(onResize)
    observer.observe(document.body)
    window.addEventListener('scroll', scheduleMeasure, { passive: true })
    window.addEventListener('resize', onResize, { passive: true })
    refreshRadii()
    measure()

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('scroll', scheduleMeasure)
      window.removeEventListener('resize', onResize)
    }
  }, [enabled])

  // Keep the shared canvas in the portrait's stacking context, under its captions.
  const mount = enabled ? document.querySelector('.pixel-portrait') : null
  return (
    <WebglEnabled.Provider value={enabled}>
      {enabled && (
        <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
          <defs>
            <clipPath id={clipId} ref={clip} clipPathUnits="userSpaceOnUse">
              <rect data-target=".atelier-sphere" />
              <rect data-target=".pixel-portrait" />
            </clipPath>
          </defs>
        </svg>
      )}
      {mount &&
        createPortal(
          <EffectsBoundary onError={() => setSupported(false)}>
            <Suspense fallback={null}>
              <WebglProvider
                eventSource={document.querySelector<HTMLElement>('.otalogia-page') ?? undefined}
                paused={!inView}
                dpr={[1, 1.5]}
                gl={{ alpha: true, antialias: true }}
                style={{ zIndex: 1, clipPath: `url(#${clipId})` }}
              >
                {null}
              </WebglProvider>
            </Suspense>
          </EffectsBoundary>,
          mount
        )}
      {children}
    </WebglEnabled.Provider>
  )
}
