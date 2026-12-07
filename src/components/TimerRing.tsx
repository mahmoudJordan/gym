import { formatClock } from '../lib/dates'

interface Props {
  remaining: number
  total: number
  size?: number
}

/** Filling ring for the rest timer. Progress is driven by state, so it stays correct after a reload. */
export function TimerRing({ remaining, total, size = 260 }: Props) {
  const stroke = 14
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const frac = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0
  return (
    <div className="relative" style={{ width: size, height: size }} role="timer" aria-live="off" aria-label={`${formatClock(remaining)} remaining`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#22222C" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="#C6FF3D"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 250ms linear' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="display text-[84px] leading-none tabular-nums">{formatClock(remaining)}</span>
        <span className="text-muted font-semibold mt-2">rest</span>
      </div>
    </div>
  )
}
