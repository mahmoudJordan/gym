import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import * as dbApi from '../db'
import { findExercise } from '../data'
import { useSettings } from '../store/settings'
import { estimate1RM, topSetSeries } from '../lib/progression'
import { formatWeight } from '../lib/units'
import { formatShortDate } from '../lib/dates'
import { ProgressChart } from '../components/ProgressChart'
import { IconButton } from '../components/Button'
import { IconChevronLeft, IconInfo } from '../components/Icons'

/** Per-exercise history: line chart of top-set weight over time and a list of past sessions. */
export function ExerciseHistory() {
  const { exerciseId = '' } = useParams()
  const navigate = useNavigate()
  const units = useSettings((s) => s.settings.units)
  const exercise = findExercise(exerciseId)
  const sets = useLiveQuery(() => dbApi.getExerciseSets(exerciseId), [exerciseId], [])
  const sessions = useLiveQuery(() => dbApi.getFinishedSessions(), [], [])

  if (!exercise) return <div className="p-6 text-ink-2">Unknown exercise.</div>

  const series = topSetSeries(sets, sessions)
  const heaviest = sets.length ? Math.max(...sets.map((s) => s.weightKg)) : 0
  const best1rm = sets.length ? Math.max(...sets.map((s) => estimate1RM(s.weightKg, s.reps))) : 0
  const bySession = new Map<string, typeof sets>()
  for (const s of sets) bySession.set(s.sessionId, [...(bySession.get(s.sessionId) ?? []), s])
  const dateOf = new Map(sessions.map((s) => [s.id, s.date]))
  const rows = [...bySession.entries()].map(([id, list]) => ({ id, date: dateOf.get(id) ?? '', list: list.sort((a, b) => a.setNumber - b.setNumber) })).sort((a, b) => (a.date < b.date ? 1 : -1))

  return (
    <div className="px-4 pt-4 pb-28 safe-top flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <IconChevronLeft size={26} />
        </IconButton>
        <h1 className="display text-3xl leading-none flex-1">{exercise.name}</h1>
        <IconButton label="How to do it" onClick={() => navigate(`/exercise/${exercise.id}`)}>
          <IconInfo size={26} />
        </IconButton>
      </div>

      {exercise.kind === 'weighted' && (
        <div className="grid grid-cols-2 gap-3">
          <div className="card p-4">
            <div className="text-muted text-sm font-semibold uppercase tracking-wide">Heaviest</div>
            <div className="display text-4xl mt-1">{heaviest ? formatWeight(heaviest, units) : '–'}</div>
          </div>
          <div className="card p-4">
            <div className="text-muted text-sm font-semibold uppercase tracking-wide">Est. 1RM</div>
            <div className="display text-4xl mt-1">{best1rm ? formatWeight(best1rm, units) : '–'}</div>
          </div>
        </div>
      )}

      {exercise.kind === 'weighted' && (
        <section className="card p-4">
          <h2 className="display text-xl mb-2">Top set over time</h2>
          <ProgressChart points={series} units={units} />
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="display text-2xl">Sessions</h2>
        {rows.length === 0 && <p className="text-muted">Nothing logged yet.</p>}
        {rows.map((r) => {
          const top = Math.max(...r.list.map((s) => s.weightKg))
          const text = exercise.kind === 'weighted'
            ? `${formatWeight(top, units)} × ${r.list.map((s) => s.reps).join(', ')}`
            : exercise.kind === 'timed' ? r.list.map((s) => `${s.reps} s`).join(', ') : `${r.list.map((s) => s.reps).join(', ')} reps`
          return (
            <div key={r.id} className="card p-4 flex items-center justify-between">
              <span className="text-ink-2 font-semibold">{r.date ? formatShortDate(r.date) : ''}</span>
              <span className="font-semibold text-lg">{text}</span>
            </div>
          )
        })}
      </section>
    </div>
  )
}
