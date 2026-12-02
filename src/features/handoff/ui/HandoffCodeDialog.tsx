import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal } from '@/shared/ui/modal/Modal'
import { Button } from '@/shared/ui/button/Button'
import { qrSvgDataUrl } from '@/shared/lib/qr/qrEncode'
import { createHandoffToken } from '../api/handoffApi'
import { classifyHandoffError, type HandoffFailure } from '../lib/handoffErrors'
import { formatHandoffCountdown, handoffFailureMessage } from '../lib/handoffCopy'
import type { HandoffToken } from '../types'

interface HandoffCodeDialogProps {
  readonly isOpen: boolean
  readonly onClose: () => void
  readonly itemId: string | null
  readonly itemTitle: string
}

type CodeState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'ready'; readonly token: HandoffToken }
  | { readonly phase: 'failed'; readonly failure: HandoffFailure }

/** Donor side: a fresh QR (the handoff link) plus the 6-character code. */
export function HandoffCodeDialog({ isOpen, onClose, itemId, itemTitle }: HandoffCodeDialogProps) {
  return (
    <Modal isOpen={isOpen && Boolean(itemId)} onClose={onClose} position="center">
      {isOpen && itemId ? <HandoffCodeBody key={itemId} itemId={itemId} itemTitle={itemTitle} onClose={onClose} /> : null}
    </Modal>
  )
}

function HandoffCodeBody({ itemId, itemTitle, onClose }: { readonly itemId: string; readonly itemTitle: string; readonly onClose: () => void }) {
  const [state, setState] = useState<CodeState>({ phase: 'loading' })
  const [now, setNow] = useState(() => Date.now())
  const controller = useRef<AbortController | null>(null)

  const fetchCode = useCallback(() => {
    controller.current?.abort()
    const next = new AbortController()
    controller.current = next
    createHandoffToken(itemId, next.signal).then(
      (token) => { if (!next.signal.aborted) { setNow(Date.now()); setState({ phase: 'ready', token }) } },
      (error: unknown) => { if (!next.signal.aborted) setState({ phase: 'failed', failure: classifyHandoffError(error) }) },
    )
  }, [itemId])

  const requestCode = () => {
    setState({ phase: 'loading' })
    fetchCode()
  }

  useEffect(() => {
    fetchCode()
    return () => controller.current?.abort()
  }, [fetchCode])

  const isReady = state.phase === 'ready'
  useEffect(() => {
    if (!isReady) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [isReady])

  const token = state.phase === 'ready' ? state.token : null
  const qrImage = useMemo(() => (token ? qrSvgDataUrl(token.url) : null), [token])
  const remainingMs = token ? Date.parse(token.expiresAt) - now : 0
  const isExpired = Boolean(token) && remainingMs <= 0
  const failure = state.phase === 'failed' ? handoffFailureMessage(state.failure, 'donor') : null

  return (
    <div className="flex flex-col gap-5 p-6 sm:p-7">
      <div className="pr-9">
        <h2 className="text-xl font-bold text-slate-900">Handoff code</h2>
        <p className="mt-1 text-sm text-slate-500">
          When you hand over <span className="font-medium">{itemTitle}</span>, let the collector scan this QR code or type the code.
        </p>
      </div>

      {state.phase === 'loading' ? (
        <p role="status" className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          Making a handoff code…
        </p>
      ) : null}

      {failure ? (
        <div role="alert" className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
          <p className="font-semibold text-slate-900">{failure.title}</p>
          <p className="mt-1">{failure.body}</p>
        </div>
      ) : null}

      {token && qrImage ? (
        <div className="space-y-4">
          <div className={'rounded-xl border border-slate-200 bg-white p-4' + (isExpired ? ' opacity-40' : '')}>
            <img
              src={qrImage}
              alt={`Handoff QR code for ${itemTitle}`}
              className="mx-auto aspect-square w-full max-w-[300px] rounded-lg object-contain"
            />
          </div>
          <div className="text-center">
            <p className="text-sm text-slate-500">Or type this code</p>
            <p
              className={'mt-1 font-mono text-4xl font-bold tracking-[0.3em] text-slate-900' + (isExpired ? ' line-through opacity-40' : '')}
              aria-label={`Handoff code ${token.code.split('').join(' ')}`}
            >
              {token.code}
            </p>
            <p className="mt-2 text-sm text-slate-500" role="timer" aria-live="off">
              {isExpired ? 'This code has expired. Tap New code.' : `Expires in ${formatHandoffCountdown(remainingMs)}`}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onClose} className="min-w-[110px]">
          Close
        </Button>
        {state.phase !== 'loading' && !(state.phase === 'failed' && state.failure === 'unavailable') ? (
          <Button variant="primary" onClick={requestCode} className="min-w-[110px]">
            New code
          </Button>
        ) : null}
      </div>
    </div>
  )
}
