export interface HandoffToken {
  readonly token: string
  readonly code: string
  readonly url: string
  readonly expiresAt: string
}

export interface HandoffCompletion {
  readonly itemId: string
  readonly claimId: string
  readonly completedAt: string
  readonly method: 'qr' | 'code'
}

export type HandoffCompleteRequest =
  | { readonly token: string }
  | { readonly itemId: string; readonly code: string }
