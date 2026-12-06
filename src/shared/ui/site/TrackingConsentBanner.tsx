import { useEffect, useRef, useState } from 'react'
import { Button } from '@/shared/ui/button/Button'
import { Link } from 'react-router-dom'

// Space kept between a focused control and the top of the banner.
const FOCUS_GAP_PX = 12
// Focus this soon after a mouse press or tap came from the pointer, so the page
// must not move: scrolling then would pull the control away before the click.
const POINTER_FOCUS_WINDOW_MS = 1000

// While the banner is open, keep focused controls visible above it (TC-041,
// WCAG 2.4.11). The banner's height is reserved at the end of the page so every
// control can scroll clear of it, native focus scrolling uses it as scroll
// padding, and a control that receives focus underneath it is scrolled up.
function useKeepFocusAboveBanner() {
  const bannerRef = useRef<HTMLElement>(null)
  const [reserved, setReserved] = useState(0)

  useEffect(() => {
    const banner = bannerRef.current
    if (!banner) return undefined
    const root = document.documentElement
    let lastPointerDown = Number.NEGATIVE_INFINITY

    const measure = () => {
      // Distance from the banner's top edge to the bottom of the viewport.
      const space = Math.max(0, Math.ceil(window.innerHeight - banner.getBoundingClientRect().top))
      setReserved(space)
      root.style.scrollPaddingBottom = `${space + FOCUS_GAP_PX}px`
    }

    const notePointerDown = () => {
      lastPointerDown = performance.now()
    }

    const revealFocused = (event: FocusEvent) => {
      if (performance.now() - lastPointerDown < POINTER_FOCUS_WINDOW_MS) return
      const target = event.target
      if (!(target instanceof Element) || banner.contains(target)) return
      const overlap = target.getBoundingClientRect().bottom - (banner.getBoundingClientRect().top - FOCUS_GAP_PX)
      if (overlap > 0) window.scrollBy({ top: overlap, behavior: 'instant' })
    }

    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(banner)
    window.addEventListener('resize', measure)
    document.addEventListener('pointerdown', notePointerDown, true)
    document.addEventListener('focusin', revealFocused)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      document.removeEventListener('pointerdown', notePointerDown, true)
      document.removeEventListener('focusin', revealFocused)
      root.style.removeProperty('scroll-padding-bottom')
    }
  }, [])

  return { bannerRef, reserved }
}

type TrackingConsentBannerProps = {
  readonly onAccept: () => void
  readonly onReject: () => void
}

export function TrackingConsentBanner({ onAccept, onReject }: TrackingConsentBannerProps) {
  const { bannerRef, reserved } = useKeepFocusAboveBanner()

  return (
    <>
    {/* Lets the end of the page scroll clear of the banner. */}
    <div aria-hidden="true" data-testid="cookie-banner-spacer" style={{ height: reserved }} />
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex justify-center px-4 pb-4 sm:px-6 sm:pb-6">
      <section ref={bannerRef} aria-label="Cookie preferences" className="pointer-events-auto max-h-[calc(100dvh-2rem)] w-full max-w-4xl overflow-y-auto rounded-[28px] border border-white/70 bg-[linear-gradient(135deg,rgba(18,18,18,0.96)_0%,rgba(34,34,34,0.94)_100%)] px-4 py-4 text-white shadow-[0_24px_80px_rgba(15,23,42,0.28)] backdrop-blur sm:px-5 sm:py-5 xl:px-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="mb-2 text-lg font-semibold text-white sm:text-2xl">
              Optional cookies
            </h2>
            <p className="m-0 text-sm leading-6 text-slate-200 sm:text-[15px]">
              Allow analytics and campaign tracking? Read our{' '}
              <Link className="font-medium text-[#A4F5A6] underline decoration-[#A4F5A6]/60 underline-offset-4 transition-colors hover:text-white" to="/cookies">
                cookie policy
              </Link>
              .
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:flex-shrink-0">
            <Button
              variant="secondary"
              className="border-0 bg-white/10 px-3 py-3 text-sm text-white ring-white/20 hover:bg-white/15"
              onClick={onReject}
            >
              Reject optional
            </Button>
            <Button
              variant="highlight"
              className="rounded-xl px-3 py-3 text-sm font-semibold outline-offset-0"
              onClick={onAccept}
            >
              Accept optional
            </Button>
          </div>
        </div>
      </section>
    </div>
    </>
  )
}
