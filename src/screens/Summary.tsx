import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import * as dbApi from '../db'
import { getExercise, getWorkout } from '../data'
import { useSettings } from '../store/settings'
import { formatDuration } from '../lib/dates'
import { recordsInSession, sessionVolumeKg, type SessionRecord } from '../lib/progression'
import { formatWeight } from '../lib/units'
import { Button } from '../components/Button'
import { IconTrophy } from '../components/Icons'
import type { Session, SetLog } from '../types'

interface Data {
  session: Session
  sets: SetLog[]
  previous?: { session: Session; sets: SetLog[] }
  records: SessionRecord[]
}

/** Reward and recap: duration, total volume, records hit, comparison with last time. */
export function Summary() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const units = useSettings((s) => s.settings.units)
  const [data, setData] = useState<Data | null | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const session = await dbApi.getSession(sessionId)
      if (!session) return setData(null)
      const sets = await dbApi.getSessionSets(sessionId)
      const prevSession = await dbApi.getPreviousSessionOf(session.workoutId, sessionId)
      const previous = prevSession ? { session: prevSession, sets: await dbApi.getSessionSets(prevSession.id) } : undefined
      const byExercise: Record<string, SetLog[]> = {}
      for (const id of new Set(sets.map((s) => s.exerciseId))) byExercise[id] = await dbApi.getExerciseSets(id, sessionId)
      const records = recordsInSession(sets, byExercise, getExercise)
      if (!cancelled) setData({ session, sets, previous, records })
    })()
    return () => {
      cancelled = true
    }
  }, [sessionId])

  if (data === undefined) return <div className="p-6 text-muted">Loading…</div>
  if (data === null)
    return (
      <div className="p-6">
        <p className="text-ink-2">Session not found.</p>
        <Button className="mt-4" onClick={() => navigate('/')}>Back to Today</Button>
      </div>
    )

  const { session, sets, previous, records } = data
  const workout = getWorkout(session.workoutId)
  const duration = (session.finishedAt ?? Date.now()) - session.startedAt
  const volume = sessionVolumeKg(sets)
  const prevVolume = previous ? sessionVolumeKg(previous.sets) : null
  const prevDuration = previous ? (previous.session.finishedAt ?? previous.session.startedAt) - previous.session.startedAt : null
  const delta = prevVolume !== null && prevVolume > 0 ? Math.round(((volume - prevVolume) / prevVolume) * 100) : null

  const byExercise = new Map<string, SetLog[]>()
  for (const s of sets) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s])

  return (
    <div className="phone min-h-dvh flex flex-col safe-top">
      <div className="flex-1 px-4 pt-6 pb-32 flex flex-col gap-4">
        <div>
          <div className="text-volt font-semibold uppercase tracking-wide text-sm">Workout complete</div>
          <h1 className="display text-5xl mt-1">{workout?.name ?? 'Workout'}</h1>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Stat label="Duration" value={formatDuration(duration)} sub={prevDuration !== null ? `last ${formatDuration(prevDuration)}` : undefined} />
          <Stat label="Volume" value={formatWeight(volume, units, false)} unit={units} sub={delta !== null ? `${delta >= 0 ? '+' : ''}${delta}% vs last` : previous ? 'same as last' : 'first time'} />
          <Stat label="Sets" value={String(sets.length)} />
          <Stat label="Records" value={String(records.length)} accent={records.length > 0} />
        </div>

        {records.length > 0 && (
          <section className="card p-4 bg-volt text-bg">
            <div className="flex items-center gap-2 display text-2xl"><IconTrophy size={26} /> Personal records</div>
            <ul className="mt-2 flex flex-col gap-1 font-semibold">
              {records.map((r) => (
                <li key={r.set.id}>
                  {getExercise(r.exerciseId).name}: {formatWeight(r.set.weightKg, units)} × {r.set.reps}
                  <span className="opacity-70"> · {r.heaviest ? 'heaviest' : 'best 1RM'}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="flex flex-col gap-2">
          <h2 className="display text-2xl">What you did</h2>
          {[...byExercise.entries()].map(([exerciseId, list]) => {
            const ex = getExercise(exerciseId)
            const prev = previous?.sets.filter((s) => s.exerciseId === exerciseId) ?? []
            const topPrev = prev.length ? Math.max(...prev.map((s) => s.weightKg)) : null
            const topNow = Math.max(...list.map((s) => s.weightKg))
            const text = ex.kind === 'weighted'
              ? `${formatWeight(topNow, units)} × ${list.map((s) => s.reps).join(', ')}`
              : ex.kind === 'timed' ? list.map((s) => `${s.reps} s`).join(', ') : `${list.map((s) => s.reps).join(', ')} reps`
            return (
              <div key={exerciseId} className="card p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-lg">{ex.name}</div>
                  <div className="text-ink-2">{text}</div>
                </div>
                {ex.kind === 'weighted' && topPrev !== null && topNow !== topPrev && (
                  <span className={`display text-xl ${topNow > topPrev ? 'text-volt' : 'text-muted'}`}>
                    {topNow > topPrev ? '▲' : '▼'} {formatWeight(Math.abs(topNow - topPrev), units)}
                  </span>
                )}
              </div>
            )
          })}
        </section>
      </div>
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] p-4 safe-bottom bg-gradient-to-t from-bg via-bg to-transparent">
        <Button variant="primary" size="xl" full className="display" onClick={() => navigate('/')}>
          Done
        </Button>
      </div>
    </div>
  )
}

function Stat({ label, value, unit, sub, accent }: { label: string; value: string; unit?: string; sub?: string; accent?: boolean }) {
  return (
    <div className={`card p-4 ${accent ? 'bg-volt text-bg' : ''}`}>
      <div className={`text-sm font-semibold uppercase tracking-wide ${accent ? 'opacity-80' : 'text-muted'}`}>{label}</div>
      <div className="display text-5xl mt-1 leading-none">
        {value}
        {unit && <span className="text-2xl text-muted ml-1">{unit}</span>}
      </div>
      {sub && <div className={`mt-1 font-medium ${accent ? 'opacity-80' : 'text-ink-2'}`}>{sub}</div>}
    </div>
  )
}
