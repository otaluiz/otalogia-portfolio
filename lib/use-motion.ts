import { useEffect, type RefObject } from 'react'

/**
 * Page motion:
 * - Dynamically loads Lenis + GSAP + ScrollTrigger + sectionTransition01 after hydration
 * - Keeps above-the-fold Hero immediately visible at opacity: 1 for instant LCP
 * - Respects prefers-reduced-motion
 */
export function usePageMotion(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const element = root.current
    if (!element) return
    let cancelled = false
    let cleanup: (() => void) | undefined

    const initRaf = requestAnimationFrame(() => {
      if (cancelled) return
      Promise.all([
        import('lenis'),
        import('gsap'),
        import('gsap/ScrollTrigger'),
        import('./section-transition'),
      ]).then(([lenisMod, gsapMod, stMod, transMod]) => {
      if (cancelled) return
      const Lenis = lenisMod.default
      const gsap = gsapMod.default
      const { ScrollTrigger } = stMod
      const { sectionTransition01, sectionTransitionScrollTarget } = transMod

      gsap.registerPlugin(ScrollTrigger)

      const mm = gsap.matchMedia()
      let lenis: InstanceType<typeof Lenis> | undefined

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        lenis = new Lenis({
          duration: 1.2,
          easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
          orientation: 'vertical',
          gestureOrientation: 'vertical',
          smoothWheel: true,
          prevent: (node) => node.closest('[data-project-dialog], [data-lenis-prevent]') !== null,
          wheelMultiplier: 1,
          touchMultiplier: 1.5,
        })

        const onAnchor = (event: MouseEvent) => {
          if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]')
          if (!link || link.target === '_blank' || link.hasAttribute('download')) return
          const url = new URL(link.href, location.href)
          if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search || !url.hash) return
          let target: HTMLElement | null
          try {
            target = document.getElementById(decodeURIComponent(url.hash.slice(1)))
          } catch {
            return
          }
          if (!target) return
          event.preventDefault()
          const destination = sectionTransitionScrollTarget(target) ?? (target.id === 'inicio' ? 0 : target)
          const finish = () => {
            if (location.hash !== url.hash) history.pushState(null, '', url.hash)
            target.focus({ preventScroll: true })
          }
          lenis?.scrollTo(destination, {
            onComplete: () => {
              ScrollTrigger.refresh()
              const updated = sectionTransitionScrollTarget(target)
              if (updated !== undefined && lenis && Math.abs(updated - lenis.animatedScroll) > 2) {
                lenis.scrollTo(updated, { duration: 0.3, onComplete: finish })
              } else finish()
            },
          })
        }
        element.addEventListener('click', onAnchor)

        lenis.on('scroll', ScrollTrigger.update)

        const tick = (time: number) => {
          lenis?.raf(time * 1000)
        }
        gsap.ticker.add(tick)
        gsap.ticker.lagSmoothing(0)

        const transitions = gsap.matchMedia()
        transitions.add({ desktop: '(min-width: 769px)', mobile: '(max-width: 768px)' }, () => {
          return sectionTransition01(element)
        })

        let refreshFrame = 0
        let lastHeight = element.scrollHeight
        const refresh = () => {
          cancelAnimationFrame(refreshFrame)
          refreshFrame = requestAnimationFrame(() => ScrollTrigger.refresh(true))
        }
        const observer = new ResizeObserver(() => {
          if (element.scrollHeight !== lastHeight) {
            lastHeight = element.scrollHeight
            refresh()
          }
        })
        observer.observe(element)
        let disposed = false
        let subRaf = 0
        document.fonts.ready.then(() => {
          if (!disposed && element.scrollHeight !== lastHeight) {
            lastHeight = element.scrollHeight
            refresh()
          }
        })
        element.addEventListener('load', refresh, true)

        const ctx = gsap.context(() => {
          const counters = gsap.utils.toArray<HTMLElement>('[data-count-to]').map((el) => ({ el, original: el.textContent }))
          counters.forEach(({ el }, i) => {
            const target = Number(el.dataset.countTo)
            const state = { value: 0 }
            const render = () => {
              el.textContent = String(Math.round(state.value)).padStart(Number(el.dataset.countPad || 0), '0') + (el.dataset.countSuffix || '')
            }
            render()
            gsap.to(state, {
              value: target,
              duration: 1.6,
              delay: i * 0.06,
              ease: 'power2.out',
              onUpdate: render,
              scrollTrigger: { trigger: '.stat-row-caldera', start: 'top 85%', once: true },
            })
          })

          return () => counters.forEach(({ el, original }) => { el.textContent = original })
        }, element)

        let ctx2: ReturnType<typeof gsap.context> | undefined
        subRaf = requestAnimationFrame(() => {
          if (disposed) return
          ctx2 = gsap.context(() => {
            gsap.to('.scroll-line', {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: document.documentElement,
                start: 'top top',
                end: 'bottom bottom',
                scrub: 0.3,
              },
            })

            gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
              gsap.from(el, {
                y: 35,
                opacity: 0,
                duration: 0.85,
                ease: 'power3.out',
                scrollTrigger: {
                  trigger: el,
                  start: 'top 88%',
                  toggleActions: 'play none none none',
                },
              })
            })

            gsap.from('.stat-card-caldera', {
              y: 35,
              opacity: 0,
              duration: 0.8,
              stagger: 0.1,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: '.stat-row-caldera',
                start: 'top 85%',
              },
            })

            gsap.from('.solution-card-caldera', {
              y: 40,
              opacity: 0,
              duration: 0.85,
              stagger: 0.12,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: '.solutions-grid-caldera',
                start: 'top 85%',
              },
            })

            gsap.from('.process-card-caldera', {
              y: 35,
              opacity: 0,
              duration: 0.8,
              stagger: 0.1,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: '.process-grid-caldera',
                start: 'top 85%',
              },
            })

            gsap.to('.hero-wave-backdrop', {
              yPercent: 12,
              ease: 'none',
              scrollTrigger: {
                trigger: '.hero-caldera-single',
                start: 'top top',
                end: 'bottom top',
                scrub: true,
              },
            })
          }, element)
        })

        return () => {
          disposed = true
          cancelAnimationFrame(subRaf)
          observer.disconnect()
          element.removeEventListener('load', refresh, true)
          element.removeEventListener('click', onAnchor)
          cancelAnimationFrame(refreshFrame)
          transitions.revert()
          ctx2?.revert()
          ctx.revert()
          gsap.ticker.remove(tick)
          lenis?.destroy()
        }
      })

      cleanup = () => mm.revert()
      })
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(initRaf)
      cleanup?.()
    }
  }, [root])
}
