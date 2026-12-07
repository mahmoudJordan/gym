import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import * as dbApi from '../db'
import { EXERCISES, WORKOUTS, getProgram } from '../data'
import { useSettings } from '../store/settings'
import { weeklyStreak } from '../lib/progression'
import { formatWeight } from '../lib/units'
import { toISODate } from '../lib/dates'
import { IconButton } from '../components/Button'
import { IconChevronLeft, IconChevronRight, IconFlame } from '../components/Icons'

/** Calendar of completed days, streak, and the list of exercises with their charts. */
export function Progress() {
  const settings = useSettings((s) => s.settings)
  const sessions = useLiveQuery(() => dbApi.getFinishedSessions(), [], [])
  const allSets = useLiveQuery(() => dbApi.db.setLogs.toArray(), [], [])
  const today = useMemo(() => new Date(), [])
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))

  const doneDates = useMemo(() => new Set(sessions.map((s) => s.date)), [sessions])
  const streak = weeklyStreak([...doneDates], today)
  const doneSessionIds = useMemo(() => new Set(sessions.map((s) => s.id)), [sessions])

  // Exercises the user has actually done, newest first, with their top weight.
  const doneExercises = useMemo(() => {
    const top = new Map<string, { weightKg: number; last: number }>()
    for (const s of allSets) {
      if (!doneSessionIds.has(s.sessionId)) continue
      const cur = top.get(s.exerciseId)
      top.set(s.exerciseId, { weightKg: Math.max(cur?.weightKg ?? 0, s.weightKg), last: Math.max(cur?.last ?? 0, s.completedAt) })
    }
    return [...top.entries()].sort((a, b) => b[1].last - a[1].last)
  }, [allSets, doneSessionIds])

  const program = getProgram(settings.programId)
  const programExerciseIds = [...new Set(WORKOUTS.filter((w) => w.programId === program.id).flatMap((w) => w.items.map((i) => i.exerciseId)))]
  const listIds = doneExercises.length ? doneExercises.map(([id]) => id) : programExerciseIds

  // Calendar grid, Monday first.
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const lead = (first.getDay() + 6) % 7
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))]
  const todayIso = toISODate(today)

  return (
    <div className="px-4 pt-4 pb-28 safe-top flex flex-col gap-4">
      <h1 className="display text-4xl">Progress</h1>

      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4 bg-volt text-bg">
          <div className="text-sm font-semibold uppercase tracking-wide opacity-80 flex items-center gap-1"><IconFlame size={16} /> Week streak</div>
          <div className="display text-5xl mt-1 leading-none">{streak}</div>
        </div>
        <div className="card p-4">
          <div className="text-sm font-semibold uppercase tracking-wide text-muted">Workouts</div>
          <div className="display text-5xl mt-1 leading-none" data-testid="workouts-count">{sessions.length}</div>
        </div>
      </div>

      <section className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <IconButton label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            <IconChevronLeft />
          </IconButton>
          <h2 className="display text-2xl">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          <IconButton label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            <IconChevronRight />
          </IconButton>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <div key={i} className="text-xs font-semibold text-muted py-1">{d}</div>
          ))}
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} />
            const iso = toISODate(d)
            const done = doneDates.has(iso)
            const isToday = iso === todayIso
            return (
              <div key={iso} className={`h-10 rounded-xl flex items-center justify-center font-semibold ${done ? 'bg-volt text-bg' : isToday ? 'bg-card-2 text-ink ring-2 ring-volt' : 'text-ink-2'}`}>
                {d.getDate()}
              </div>
            )
          })}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="display text-2xl">Exercises</h2>
        {listIds.map((id) => {
          const ex = EXERCISES.find((e) => e.id === id)
          if (!ex) return null
          const top = doneExercises.find(([x]) => x === id)?.[1]
          return (
            <Link key={id} to={`/progress/${id}`} className="card p-4 flex items-center justify-between btn-press">
              <span className="font-semibold text-lg">{ex.name}</span>
              <span className="display text-2xl text-volt">{top && ex.kind === 'weighted' ? formatWeight(top.weightKg, settings.units) : top ? '✓' : ''}</span>
            </Link>
          )
        })}
      </section>
    </div>
  )
}
