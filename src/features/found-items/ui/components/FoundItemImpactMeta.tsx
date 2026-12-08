import { classNames } from '@/shared/utils/classNames'

interface FoundItemImpactMetaProps {
  readonly impactPoints: number
  readonly align?: 'start' | 'end'
  readonly compact?: boolean
}

export function FoundItemImpactMeta({
  impactPoints,
  align = 'end',
  compact = false,
}: FoundItemImpactMetaProps) {
  return (
    <div className={classNames('space-y-1', align === 'end' && 'text-right')}>
      <p
        className={classNames(
          compact ? 'inline-flex rounded-full bg-tc-brand-mintSoft px-2.5 py-1 text-[13px] leading-5 font-semibold tabular-nums text-tc-brand-deep' : 'text-xl leading-7 font-semibold tracking-[-0.015em] tabular-nums text-tc-brand-ink',
        )}
      >
        {impactPoints} pts
      </p>
    </div>
  )
}