import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import * as dbApi from '../db'
import { WORKOUTS, getExercise, getProgram, getWorkout } from '../data'
import { useSettings } from '../store/settings'
import { useWorkout } from '../store/workout'
import { useAuth } from '../store/auth'
import { missedWorkout, nextTrainingDay, weekStrip, workoutForDate, type WeekDay } from '../lib/schedule'
import { WEEKDAY_LONG, toISODate, weekdayOf } from '../lib/dates'
import { formatLastTime, summarizeLastTime } from '../lib/progression'
import { formatWeight } from '../lib/units'
import { WeekStrip } from '../components/WeekStrip'
import { Button } from '../components/Button'
import { IconPlay } from '../components/Icons'
import type { Workout } from '../types'

const STRETCHES = ['Hip flexor stretch · 30 s each side', 'Hamstring stretch · 30 s each side', 'Chest doorway stretch · 30 s', 'Cat-cow · 10 slow reps', 'Easy 10-minute walk']

export function Today() {
  const navigate = useNavigate()
  const settings = useSettings((s) => s.settings)
  const active = useWorkout((s) => s.active)
  const start = useWorkout((s) => s.start)
  const authChecked = useAuth((s) => s.checked)
  const user = useAuth((s) => s.user)
  const program = getProgram(settings.programId)
  const days = settings.trainingDays
  const today = useMemo(() => new Date(), [])
  const [selectedIso, setSelectedIso] = useState(toISODate(today))

  const sessions = useLiveQuery(() => dbApi.getFinishedSessions(), [], [])
  const week = useMemo(() => weekStrip(program, days, sessions, today), [program, days, sessions, today])
  const selected = week.find((d) => d.iso === selectedIso) ?? week[0]
  const isToday = selected.iso === toISODate(today)
  const workout = workoutForDate(program, days, WORKOUTS, selected.date)
  const doneSession = sessions.filter((s) => s.date === selected.iso).sort((a, b) => b.startedAt - a.startedAt)[0]
  const missed = isToday && !active ? missedWorkout(program, days, sessions, today) : null
  const missedWorkoutObj = missed?.workoutId ? getWorkout(missed.workoutId) : undefined

  const exerciseIds = workout?.items.map((i) => i.exerciseId) ?? []
  const lastMap = useLiveQuery(() => dbApi.getLastSetsMap(exerciseIds), [workout?.id, sessions.length], {} as Record<string, never[]>)

  const begin = async (w: Workout) => {
    await start(w, settings)
    navigate('/workout')
  }

  const activeWorkout = active ? getWorkout(active.workoutId) : undefined

  return (
    <div className="px-4 pt-4 pb-28 safe-top flex flex-col gap-4">
      <header className="flex items-end justify-between">
        <div>
          <div className="text-muted font-semibold">{today.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          <h1 className="display text-4xl mt-1">{isToday ? 'Today' : WEEKDAY_LONG[weekdayOf(selected.date)]}</h1>
        </div>
        <span className="text-sm font-semibold text-ink-2 bg-card px-3 py-2 rounded-xl">{program.name}</span>
      </header>

      <WeekStrip days={week} selectedIso={selectedIso} onSelect={(d: WeekDay) => setSelectedIso(d.iso)} />

      {active && activeWorkout && (
        <section className="card p-5 ring-2 ring-volt">
          <div className="text-volt font-semibold text-sm uppercase tracking-wide">In progress</div>
          <div className="display text-3xl mt-1">{activeWorkout.name}</div>
          <Button variant="primary" size="lg" full className="mt-4" onClick={() => navigate('/workout')}>
            <IconPlay size={22} /> Resume workout
          </Button>
        </section>
      )}

      {missed && missedWorkoutObj && !doneSession && (
        <section className="card p-5">
          <div className="text-danger font-semibold text-sm uppercase tracking-wide">Missed {WEEKDAY_LONG[weekdayOf(missed.date)]}</div>
          <div className="display text-2xl mt-1">{missedWorkoutObj.name}</div>
          <p className="text-ink-2 mt-1">No worries. Do it today and stay on track.</p>
          <Button size="lg" full className="mt-4" onClick={() => begin(missedWorkoutObj)}>
            Do it today
          </Button>
        </section>
      )}

      {doneSession && (
        <section className="card p-5 bg-volt text-bg">
          <div className="font-semibold text-sm uppercase tracking-wide opacity-80">Completed</div>
          <div className="display text-3xl mt-1">{getWorkout(doneSession.workoutId)?.name ?? 'Workout'}</div>
          <Link to={`/summary/${doneSession.id}`} className="tap inline-flex items-center justify-center mt-3 h-14 px-5 rounded-2xl bg-bg text-ink font-semibold">
            View summary
          </Link>
        </section>
      )}

      {authChecked && !user && sessions.length > 0 && !active && (
        <Link to="/account" className="card p-4 flex items-center justify-between btn-press">
          <div>
            <div className="font-semibold text-lg">Back up your progress</div>
            <div className="text-ink-2 text-sm">Sign in to sync across devices</div>
          </div>
          <span className="text-volt display text-2xl">›</span>
        </Link>
      )}

      {workout ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="display text-3xl">{workout.name}</h2>
            <span className="text-muted font-semibold">{workout.items.length} exercises</span>
          </div>
          <ul className="flex flex-col gap-2">
            {workout.items.map((item) => {
              const ex = getExercise(item.exerciseId)
              const last = summarizeLastTime(lastMap?.[item.exerciseId] ?? [])
              const repUnit = ex.kind === 'timed' ? 's' : ''
              return (
                <li key={item.exerciseId}>
                  <Link to={`/exercise/${ex.id}`} className="card p-4 flex items-center gap-4 btn-press">
                    <img src={ex.animation.type === 'frames' ? ex.animation.src[0] : ''} alt="" className="w-16 h-16 rounded-xl object-cover bg-white shrink-0" loading="lazy" />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-lg leading-tight">{ex.name}</div>
                      <div className="text-ink-2 mt-0.5">
                        {item.sets} × {item.repMin === item.repMax ? item.repMax : `${item.repMin}–${item.repMax}`}{repUnit}
                        {last && <span className="text-muted"> · last {formatLastTime(last, ex, (kg) => formatWeight(kg, settings.units))}</span>}
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
          {!active && !doneSession && (
            <Button variant="primary" size="xl" full className="mt-2 display" onClick={() => begin(workout)}>
              <IconPlay size={28} /> {isToday ? 'Start workout' : 'Start this workout today'}
            </Button>
          )}
        </section>
      ) : (
        <section className="card p-5">
          <div className="display text-3xl">Rest day</div>
          <p className="text-ink-2 mt-1">
            Muscles grow while you rest.{' '}
            {(() => {
              const n = nextTrainingDay(program, days, selected.date)
              return n ? `Next session: ${WEEKDAY_LONG[weekdayOf(n)]}.` : ''
            })()}
          </p>
          <h3 className="display text-xl mt-5 text-volt">Optional light stretch</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {STRETCHES.map((s) => (
              <li key={s} className="flex gap-3 text-ink-2"><span className="text-volt">•</span>{s}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
