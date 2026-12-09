import { useEffect, useId, useRef, type RefObject } from 'react'
import { Modal } from './Modal'
import { Button } from '../button/Button'
import { focusFallbackIfLost } from './modalFocus'

interface ConfirmDialogProps {
  readonly isOpen: boolean
  readonly title: string
  readonly message: string
  readonly confirmLabel: string
  readonly onConfirm: () => void
  readonly onCancel: () => void
  /** True while the confirmed request runs: both buttons are disabled and the dialog cannot be dismissed. */
  readonly isConfirming?: boolean
  /** Focused after the dialog closes if focus was lost (for example the row that opened it was removed). */
  readonly restoreFocusRef?: RefObject<HTMLElement | null>
}

/**
 * Asks before a destructive action. Cancel comes first in the DOM, so the modal
 * focuses it when it opens; Escape and the overlay both cancel.
 */
export function ConfirmDialog({
  isOpen, title, message, confirmLabel, onConfirm, onCancel, isConfirming = false, restoreFocusRef,
}: ConfirmDialogProps) {
  const messageId = useId()
  const fallbackRef = useRef(restoreFocusRef)
  useEffect(() => { fallbackRef.current = restoreFocusRef })
  const wasOpen = useRef(isOpen)
  // Passive effects run after Modal has returned focus to its launcher, so this only
  // acts when that launcher is gone: on close, or when this dialog itself unmounts.
  useEffect(() => {
    if (wasOpen.current && !isOpen) focusFallbackIfLost(document, fallbackRef.current?.current)
    wasOpen.current = isOpen
  }, [isOpen])
  useEffect(() => () => {
    if (wasOpen.current) focusFallbackIfLost(document, fallbackRef.current?.current)
  }, [])

  return (
    <Modal
      isOpen={isOpen}
      onClose={isConfirming ? () => {} : onCancel}
      closeOnOverlayClick={!isConfirming}
      hideCloseButton
      role="alertdialog"
      ariaDescribedBy={messageId}
    >
      <div className="space-y-4 p-6">
        <h2 className="text-xl font-bold text-tc-brand-ink">{title}</h2>
        <p id={messageId} className="text-sm leading-6 text-tc-brand-body">{message}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={isConfirming}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm} disabled={isConfirming}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  )
}
