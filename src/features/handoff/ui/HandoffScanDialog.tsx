import { useEffect, useId, useRef, useState } from 'react'
import { Modal } from '@/shared/ui/modal/Modal'
import { Button } from '@/shared/ui/button/Button'
import { CameraQrScanner, type CameraQrStatus } from '@/shared/ui/qr'
import { completeHandoff } from '../api/handoffApi'
import { isCompleteHandoffCode } from '../lib/handoffCode'
import { handoffFailureMessage } from '../lib/handoffCopy'
import { classifyHandoffError, isUncertainFailure, type HandoffFailure } from '../lib/handoffErrors'
import { parseHandoffQr } from '../lib/handoffLink'
import type { HandoffCompleteRequest, HandoffCompletion } from '../types'
import { HandoffCodeInput } from './HandoffCodeInput'

interface HandoffScanDialogProps {
  readonly isOpen: boolean
  readonly onClose: () => void
  readonly itemId: string | null
  readonly itemTitle: string
  readonly onCompleted: (completion: HandoffCompletion) => void
}

/** Collector side: scan the donor's QR, or type the 6-character code. */
export function HandoffScanDialog({ isOpen, onClose, itemId, itemTitle, onCompleted }: HandoffScanDialogProps) {
  return (
    <Modal isOpen={isOpen && Boolean(itemId)} onClose={onClose} position="center">
      {isOpen && itemId ? <HandoffScanBody key={itemId} itemId={itemId} itemTitle={itemTitle} onClose={onClose} onCompleted={onCompleted} /> : null}
    </Modal>
  )
}

type Mode = 'intro' | 'camera' | 'code'
type Submission =
  | { readonly phase: 'idle' }
  | { readonly phase: 'submitting' }
  | { readonly phase: 'failed'; readonly failure: HandoffFailure; readonly afterUncertainAttempt: boolean }

const cameraCopy: Partial<Record<CameraQrStatus, { readonly title: string; readonly body: string }>> = {
  starting: { title: 'Allow camera access', body: 'If your browser asks to use the camera, choose Allow.' },
  scanning: { title: 'Scanning', body: 'Point your camera at the QR code on the donor’s screen.' },
  detected: { title: 'QR code found', body: 'Checking the code…' },
  denied: {
    title: 'Camera access is blocked',
    body: 'To turn it on, open your browser’s site settings (tap the icon next to the web address), set Camera to Allow, then tap Try camera again. Or type the code instead.',
  },
  'no-camera': { title: 'No camera found', body: 'This device or browser has no camera we can use. Type the code from the donor’s screen instead.' },
  unavailable: { title: 'The camera is busy', body: 'Close other apps that are using the camera, then tap Try camera again. Or type the code instead.' },
  error: { title: 'The camera couldn’t start', body: 'Tap Try camera again, or type the code instead.' },
}

function HandoffScanBody({ itemId, itemTitle, onClose, onCompleted }: {
  readonly itemId: string
  readonly itemTitle: string
  readonly onClose: () => void
  readonly onCompleted: (completion: HandoffCompletion) => void
}) {
  const [mode, setMode] = useState<Mode>('intro')
  const [cameraStatus, setCameraStatus] = useState<CameraQrStatus>('starting')
  const [isInvalidQr, setIsInvalidQr] = useState(false)
  const [scannerKey, setScannerKey] = useState(0)
  const [code, setCode] = useState('')
  const [submission, setSubmission] = useState<Submission>({ phase: 'idle' })
  const uncertain = useRef(false)
  const codeInput = useRef<HTMLInputElement>(null)
  const isSubmitting = submission.phase === 'submitting'
  const failureId = useId()

  // Keyboard and screen-reader users land in the code field, not on the button
  // that replaced "Type the code instead" (Enter there would reopen the camera).
  useEffect(() => {
    if (mode === 'code') codeInput.current?.focus()
  }, [mode])

  // The field is disabled while a code is sent, so focus falls to the page.
  // After a failure, put it back in the field (the failure is its description).
  useEffect(() => {
    if (mode === 'code' && submission.phase === 'failed') codeInput.current?.focus()
  }, [mode, submission])

  const restartCamera = () => {
    setIsInvalidQr(false)
    setCameraStatus('starting')
    setSubmission({ phase: 'idle' })
    setScannerKey((key) => key + 1)
    setMode('camera')
  }

  const submit = async (request: HandoffCompleteRequest, renewed = false): Promise<void> => {
    setSubmission({ phase: 'submitting' })
    try {
      const completion = await completeHandoff(request)
      onCompleted(completion)
    } catch (error) {
      const failure = classifyHandoffError(error)
      // A renewed sign-in rejects the first send unsent; one automatic retry is safe.
      if (failure === 'retry' && !renewed) return submit(request, true)
      const afterUncertainAttempt = uncertain.current
      if (isUncertainFailure(failure)) uncertain.current = true
      setSubmission({ phase: 'failed', failure, afterUncertainAttempt })
    }
  }

  const onDetected = (payload: string) => {
    const token = parseHandoffQr(payload, window.location.origin)
    if (!token) {
      setIsInvalidQr(true)
      return
    }
    void submit({ token })
  }

  const failure = submission.phase === 'failed'
    ? handoffFailureMessage(submission.failure, 'collector', { afterUncertainAttempt: submission.afterUncertainAttempt })
    : null
  const cameraMessage = isInvalidQr
    ? { title: 'This isn’t a TruCycle handoff code', body: 'Ask the donor to tap Show handoff code on their item, then scan again.' }
    : cameraCopy[cameraStatus]
  const cameraFailed = ['denied', 'no-camera', 'unavailable', 'error'].includes(cameraStatus)

  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="pr-9">
        <h2 className="text-xl font-semibold tracking-[-0.015em] text-tc-brand-ink">Scan to collect</h2>
        <p className="mt-1 text-sm leading-6 text-tc-brand-body">
          Collecting <span className="font-semibold text-tc-brand-ink">{itemTitle}</span>. Ask the donor to open Show handoff code.
        </p>
      </div>

      {mode === 'intro' ? (
        <div className="space-y-2 rounded-tc-md border border-tc-brand-line bg-tc-brand-soft p-4 text-sm text-tc-brand-body">
          <p className="font-semibold text-tc-brand-ink">We’ll use your camera to scan the donor’s QR code</p>
          <p>When you tap Start camera, your browser will ask to use the camera. Choose Allow.</p>
        </div>
      ) : null}

      {mode === 'camera' ? (
        <div className="space-y-3">
          {!cameraFailed && !isInvalidQr && submission.phase === 'idle' ? (
            <div className="flex justify-center">
              <CameraQrScanner
                key={scannerKey}
                isActive
                onDetected={onDetected}
                onStatusChange={setCameraStatus}
              />
            </div>
          ) : null}
          {cameraMessage && submission.phase === 'idle' ? (
            <div role={cameraFailed || isInvalidQr ? 'alert' : 'status'} className="text-sm text-tc-brand-body">
              <p className="font-semibold text-tc-brand-ink">{cameraMessage.title}</p>
              <p className="mt-1">{cameraMessage.body}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {mode === 'code' ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (isCompleteHandoffCode(code) && !isSubmitting) void submit({ itemId, code })
          }}
        >
          <HandoffCodeInput ref={codeInput} value={code} onChange={setCode} disabled={isSubmitting} errorId={failure ? failureId : undefined} />
          <Button type="submit" variant="primary" className="w-full" disabled={!isCompleteHandoffCode(code) || isSubmitting}>
            {isSubmitting ? 'Completing handoff…' : 'Collect item'}
          </Button>
        </form>
      ) : null}

      {mode === 'camera' && isSubmitting ? <p role="status" className="text-sm text-tc-brand-body">Completing handoff…</p> : null}

      {failure ? (
        <div id={failureId} role="alert" className={failure.tone === 'neutral' ? 'rounded-tc-md border border-tc-brand-line bg-tc-brand-soft p-4 text-sm text-tc-brand-body' : 'rounded-tc-md border border-tc-brand-dangerLine bg-tc-brand-dangerSoft p-4 text-sm text-tc-brand-ink'}>
          <p className={failure.tone === 'neutral' ? 'font-semibold text-tc-brand-ink' : 'font-semibold text-tc-brand-danger'}>{failure.title}</p>
          <p className="mt-1">{failure.body}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
        {mode !== 'code' ? (
          <Button variant="secondary" disabled={isSubmitting} onClick={() => { setSubmission({ phase: 'idle' }); setMode('code') }}>
            Type the code instead
          </Button>
        ) : (
          <Button variant="secondary" disabled={isSubmitting} onClick={restartCamera}>Use the camera</Button>
        )}
        {mode === 'intro' ? <Button variant="primary" onClick={restartCamera}>Start camera</Button> : null}
        {mode === 'camera' && (cameraFailed || isInvalidQr || submission.phase === 'failed') ? (
          <Button variant="primary" disabled={isSubmitting} onClick={restartCamera}>
            {isInvalidQr || submission.phase === 'failed' ? 'Scan again' : 'Try camera again'}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
