import type { Weekday } from '../types'
import { WEEKDAYS, WEEKDAY_LABEL } from '../lib/dates'
import { vibrate } from '../lib/device'

/** Seven toggle chips, Monday first. Big enough for a thumb. */
export function DayPicker({ value, onChange }: { value: Weekday[]; onChange: (days: Weekday[]) => void }) {
  const toggle = (d: Weekday) => {
    vibrate(6)
    onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d])
  }
  return (
    <div className="grid grid-cols-7 gap-1" role="group" aria-label="Training days">
      {WEEKDAYS.map((d) => {
        const on = value.includes(d)
        return (
          <button key={d} type="button" aria-pressed={on} onClick={() => toggle(d)} className={`btn-press h-[64px] rounded-2xl flex flex-col items-center justify-center ${on ? 'bg-volt text-bg' : 'bg-card-2 text-ink'}`}>
            <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{WEEKDAY_LABEL[d]}</span>
            <span className="display text-2xl mt-0.5">{on ? 'Lift' : 'Rest'}</span>
          </button>
        )
      })}
    </div>
  )
}
