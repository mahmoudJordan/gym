import { IconMinus, IconPlus } from './Icons'
import { vibrate } from '../lib/device'

interface Props {
  label: string
  value: string
  unit?: string
  onMinus: () => void
  onPlus: () => void
  onTapValue?: () => void
  hint?: string
}

/** Large number with − and + on each side. Tapping the number opens the keypad fallback. */
export function Stepper({ label, value, unit, onMinus, onPlus, onTapValue, hint }: Props) {
  return (
    <div className="card p-3">
      <div className="flex items-center justify-between px-2 pb-1">
        <span className="text-sm font-semibold text-ink-2 uppercase tracking-wide">{label}</span>
        {hint && <span className="text-sm font-semibold text-volt">{hint}</span>}
      </div>
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`Decrease ${label}`} onClick={onMinus} className="tap btn-press h-[72px] w-[72px] shrink-0 rounded-2xl bg-card-2 flex items-center justify-center text-ink">
          <IconMinus size={30} strokeWidth={3} />
        </button>
        <button
          type="button"
          aria-label={`${label} ${value}${unit ? ' ' + unit : ''}, tap to type`}
          onClick={() => {
            vibrate(6)
            onTapValue?.()
          }}
          className="flex-1 h-[72px] rounded-2xl flex items-baseline justify-center gap-1 btn-press"
        >
          <span className="display text-[56px] leading-none tabular-nums">{value}</span>
          {unit && <span className="display text-2xl text-muted">{unit}</span>}
        </button>
        <button type="button" aria-label={`Increase ${label}`} onClick={onPlus} className="tap btn-press h-[72px] w-[72px] shrink-0 rounded-2xl bg-card-2 flex items-center justify-center text-ink">
          <IconPlus size={30} strokeWidth={3} />
        </button>
      </div>
    </div>
  )
}
