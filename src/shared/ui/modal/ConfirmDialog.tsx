import { Modal } from './Modal'
import { Button } from '../button/Button'

interface ConfirmDialogProps {
  readonly isOpen: boolean
  readonly title: string
  readonly message: string
  readonly confirmLabel: string
  readonly onConfirm: () => void
  readonly onCancel: () => void
  readonly isConfirming?: boolean
}

/**
 * Asks before a destructive action. Cancel comes first in the DOM, so the modal
 * focuses it when it opens; Escape and the overlay both cancel.
 */
export function ConfirmDialog({ isOpen, title, message, confirmLabel, onConfirm, onCancel, isConfirming = false }: ConfirmDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onCancel} hideCloseButton>
      <div className="space-y-4 p-6">
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        <p className="text-sm leading-6 text-slate-600">{message}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={isConfirming}>Cancel</Button>
          <Button variant="danger" onClick={onConfirm} disabled={isConfirming}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  )
}
