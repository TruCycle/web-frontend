import { useId, type Ref } from 'react'
import { HANDOFF_CODE_LENGTH, normalizeHandoffCodeInput } from '../lib/handoffCode'

interface HandoffCodeInputProps {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly disabled?: boolean
  readonly ref?: Ref<HTMLInputElement>
  /** Id of a failure message to read with the field. */
  readonly errorId?: string
}

/** One field for the 6-character code. Typing or pasting is uppercased and filtered. */
export function HandoffCodeInput({ value, onChange, disabled = false, ref, errorId }: HandoffCodeInputProps) {
  const inputId = useId()
  const hintId = useId()
  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="text-sm font-semibold text-tc-brand-ink">
        6-character code
      </label>
      <input
        ref={ref}
        id={inputId}
        type="text"
        className="h-14 w-full rounded-tc-md border border-tc-brand-control bg-white px-3 text-center font-mono text-2xl font-bold uppercase tracking-[0.3em] text-tc-brand-ink outline-none placeholder:text-tc-brand-muted focus:border-tc-brand-deep focus:ring-2 focus:ring-tc-brand-mint disabled:cursor-not-allowed disabled:bg-tc-brand-soft"
        value={value}
        disabled={disabled}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="one-time-code"
        autoCorrect="off"
        spellCheck={false}
        maxLength={HANDOFF_CODE_LENGTH * 4}
        aria-describedby={errorId ? `${hintId} ${errorId}` : hintId}
        placeholder="ABC234"
        onChange={(event) => onChange(normalizeHandoffCodeInput(event.currentTarget.value))}
      />
      <p id={hintId} className="text-xs leading-5 text-tc-brand-muted">
        Use the code on the donor&apos;s screen. Codes never use 0, O, 1 or I.
      </p>
    </div>
  )
}
