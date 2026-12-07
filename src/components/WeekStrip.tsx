import type { WeekDay } from '../lib/schedule'
import { WEEKDAY_LABEL, weekdayOf } from '../lib/dates'
import { IconCheck } from './Icons'
import { vibrate } from '../lib/device'

interface Props {
  days: WeekDay[]
  selectedIso: string
  onSelect: (day: WeekDay) => void
}

/** Seven days, Monday first: done, today, upcoming, rest, missed. Tapping a day previews it. */
export function WeekStrip({ days, selectedIso, onSelect }: Props) {
  return (
    <div className="grid grid-cols-7 gap-1" role="tablist" aria-label="This week">
      {days.map((d) => {
        const selected = d.iso === selectedIso
        const isToday = d.status === 'today'
        const style =
          d.status === 'done'
            ? 'bg-volt text-bg'
            : d.status === 'rest'
              ? 'bg-card text-muted'
              : d.status === 'missed'
                ? 'bg-card text-danger'
                : 'bg-card-2 text-ink'
        return (
          <button
            key={d.iso}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={`${WEEKDAY_LABEL[weekdayOf(d.date)]} ${d.date.getDate()}, ${d.status}`}
            onClick={() => {
              vibrate(6)
              onSelect(d)
            }}
            className={`btn-press flex flex-col items-center justify-center h-[64px] rounded-2xl ${style} ${selected ? 'ring-2 ring-volt ring-offset-2 ring-offset-bg' : ''}`}
          >
            <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{WEEKDAY_LABEL[weekdayOf(d.date)]}</span>
            <span className="display text-2xl leading-none mt-0.5 flex items-center gap-0.5">
              {d.status === 'done' ? <IconCheck size={22} strokeWidth={3} /> : d.date.getDate()}
            </span>
            {isToday && d.status !== 'done' && <span className="w-1.5 h-1.5 rounded-full bg-volt mt-0.5" />}
          </button>
        )
      })}
    </div>
  )
}
