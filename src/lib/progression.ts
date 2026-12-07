// Progression and personal-record logic. Pure functions, no storage access.
import type { Exercise, SetLog, Session, WorkoutItem } from '../types'
import { round3 } from './units'
import { addDays, fromISODate, startOfWeek, toISODate } from './dates'

/** Epley estimate of a one-rep max. */
export function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0
  return round3(weightKg * (1 + reps / 30))
}

export interface LastTime {
  /** Top weight used last session (kg). */
  weightKg: number
  /** Reps per set, in set order. */
  reps: number[]
  sets: SetLog[]
}

/** Summarise the sets of the most recent session for an exercise. */
export function summarizeLastTime(sets: SetLog[]): LastTime | null {
  if (!sets.length) return null
  const ordered = [...sets].sort((a, b) => a.setNumber - b.setNumber)
  return {
    weightKg: Math.max(...ordered.map((s) => s.weightKg)),
    reps: ordered.map((s) => s.reps),
    sets: ordered,
  }
}

/** "40 kg × 10, 10, 8" or "10, 10, 8 reps" for bodyweight, "45 s, 40 s" for timed. */
export function formatLastTime(last: LastTime, exercise: Exercise, fmtWeight: (kg: number) => string): string {
  if (exercise.kind === 'timed') return last.reps.map((r) => `${r} s`).join(', ')
  if (exercise.kind === 'bodyweight') return `${last.reps.join(', ')} reps`
  return `${fmtWeight(last.weightKg)} × ${last.reps.join(', ')}`
}

export interface Suggestion {
  weightKg: number
  reps: number
  /** True when the weight was bumped because every set hit repMax last time. */
  progressed: boolean
}

/**
 * Pre-fill for a set. Uses the same set number from last session when it exists.
 * When every set last session reached repMax, the weight goes up one step and
 * reps drop back to repMin.
 */
export function suggestForSet(
  exercise: Exercise,
  item: WorkoutItem,
  lastSets: SetLog[],
  setNumber: number,
): Suggestion {
  const last = summarizeLastTime(lastSets)
  if (!last) {
    return { weightKg: exercise.startWeightKg ?? 0, reps: item.repMin, progressed: false }
  }
  const everyHitTop = last.sets.length >= item.sets && last.sets.every((s) => s.reps >= item.repMax)
  const step = exercise.kind === 'weighted' ? exercise.weightStepKg : 0
  if (everyHitTop && exercise.kind === 'weighted') {
    return { weightKg: round3(last.weightKg + step), reps: item.repMin, progressed: true }
  }
  if (everyHitTop && exercise.kind !== 'weighted') {
    // Bodyweight / timed: progress the reps or seconds instead of the load.
    const bump = exercise.kind === 'timed' ? 5 : 1
    return { weightKg: 0, reps: item.repMax + bump, progressed: true }
  }
  const same = last.sets.find((s) => s.setNumber === setNumber) ?? last.sets[last.sets.length - 1]
  return { weightKg: same.weightKg, reps: same.reps, progressed: false }
}

export interface RecordCheck {
  heaviest: boolean
  best1rm: boolean
}

/** Detect whether a set beats every earlier set for the exercise. Strictly greater, so ties do not re-celebrate. */
export function detectRecords(candidate: Pick<SetLog, 'weightKg' | 'reps'>, prior: SetLog[], exercise: Exercise): RecordCheck {
  if (exercise.kind !== 'weighted' || candidate.weightKg <= 0 || candidate.reps <= 0) {
    return { heaviest: false, best1rm: false }
  }
  if (!prior.length) return { heaviest: false, best1rm: false } // first ever set is a baseline, not a record
  const maxW = Math.max(...prior.map((s) => s.weightKg))
  const max1rm = Math.max(...prior.map((s) => estimate1RM(s.weightKg, s.reps)))
  return {
    heaviest: candidate.weightKg > maxW,
    best1rm: estimate1RM(candidate.weightKg, candidate.reps) > max1rm,
  }
}

export interface SessionRecord {
  exerciseId: string
  set: SetLog
  heaviest: boolean
  best1rm: boolean
}

/**
 * Records set during one session, replayed in time order against every
 * earlier set of the same exercise (so a summary can be rebuilt after a reload).
 */
export function recordsInSession(sessionSets: SetLog[], allSetsByExercise: Record<string, SetLog[]>, exerciseOf: (id: string) => Exercise): SessionRecord[] {
  const out: SessionRecord[] = []
  for (const set of [...sessionSets].sort((a, b) => a.completedAt - b.completedAt)) {
    const prior = (allSetsByExercise[set.exerciseId] ?? []).filter((s) => s.completedAt < set.completedAt && s.id !== set.id)
    const r = detectRecords(set, prior, exerciseOf(set.exerciseId))
    if (r.heaviest || r.best1rm) out.push({ exerciseId: set.exerciseId, set, ...r })
  }
  return out
}

export function sessionVolumeKg(sets: SetLog[]): number {
  return sets.reduce((sum, s) => sum + s.weightKg * s.reps, 0)
}

/** Top-set weight per session for a chart. */
export function topSetSeries(sets: SetLog[], sessions: Session[]): { date: string; weightKg: number; reps: number }[] {
  const bySession = new Map<string, SetLog[]>()
  for (const s of sets) {
    const list = bySession.get(s.sessionId) ?? []
    list.push(s)
    bySession.set(s.sessionId, list)
  }
  const dateOf = new Map(sessions.map((s) => [s.id, s.date]))
  const out: { date: string; weightKg: number; reps: number }[] = []
  for (const [sessionId, list] of bySession) {
    const date = dateOf.get(sessionId)
    if (!date) continue
    const top = list.reduce((a, b) => (b.weightKg > a.weightKg ? b : a))
    out.push({ date, weightKg: top.weightKg, reps: top.reps })
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}

/**
 * Weekly streak: consecutive calendar weeks, ending with the current week (or
 * last week if this week has no session yet), that contain at least one finished session.
 */
export function weeklyStreak(doneDates: string[], today: Date): number {
  if (!doneDates.length) return 0
  const weeks = new Set(doneDates.map((iso) => toISODate(startOfWeek(fromISODate(iso)))))
  let cursor = startOfWeek(today)
  if (!weeks.has(toISODate(cursor))) cursor = addDays(cursor, -7)
  let streak = 0
  while (weeks.has(toISODate(cursor))) {
    streak++
    cursor = addDays(cursor, -7)
  }
  return streak
}
