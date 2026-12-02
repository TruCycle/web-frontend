// Typed fallback for the 6-character handoff code. The alphabet leaves out
// characters people confuse when reading a code aloud (0/O, 1/I/L).
// Keep in step with the backend's code generator (see PR open questions).
export const HANDOFF_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const HANDOFF_CODE_LENGTH = 6

/** Uppercases, drops spaces/dashes and characters outside the alphabet, caps the length. */
export function normalizeHandoffCodeInput(raw: string): string {
  let result = ''
  for (const character of raw.toUpperCase()) {
    if (HANDOFF_CODE_ALPHABET.includes(character)) result += character
    if (result.length === HANDOFF_CODE_LENGTH) break
  }
  return result
}

export function isCompleteHandoffCode(value: string): boolean {
  return value.length === HANDOFF_CODE_LENGTH && normalizeHandoffCodeInput(value) === value
}
