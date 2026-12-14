import type { Program, Session, Weekday, Workout } from '../types'
import { WEEKDAYS, addDays, startOfWeek, toISODate, weekIndex, weekdayOf } from './dates'

/** The user's training days in Monday-first order, falling back to the program's suggestion. */
export function trainingDaysOf(program: Program, days: Weekday[] | undefined): Weekday[] {
  const chosen = (days ?? []).length ? days! : program.defaultDays
  return WEEKDAYS.filter((d) => chosen.includes(d))
}

/**
 * Which workout (if any) is scheduled for a date. Training days take the next
 * workout in the program's rotation, continuing across weeks, so Full Body
 * Starter gives A B A one week and B A B the next on three days.
 */
export function workoutIdForDate(program: Program, days: Weekday[], date: Date): string | null {
  const order = trainingDaysOf(program, days)
  const dayIndex = order.indexOf(weekdayOf(date))
  if (dayIndex < 0) return null
  const ids = program.rotation.workoutIds
  if (!ids.length) return null
  const n = weekIndex(date) * order.length + dayIndex
  return ids[((n % ids.length) + ids.length) % ids.length]
}

export function workoutForDate(program: Program, days: Weekday[], workouts: Workout[], date: Date): Workout | null {
  const id = workoutIdForDate(program, days, date)
  return id ? workouts.find((w) => w.id === id) ?? null : null
}

export type DayStatus = 'done' | 'today' | 'upcoming' | 'rest' | 'missed'

export interface WeekDay {
  date: Date
  iso: string
  workoutId: string | null
  status: DayStatus
}

/** The seven days (Mon–Sun) of the week containing `today`, with a status each. */
export function weekStrip(program: Program, days: Weekday[], sessions: Session[], today: Date): WeekDay[] {
  const start = startOfWeek(today)
  const todayIso = toISODate(today)
  const doneDates = new Set(sessions.filter((s) => s.status === 'done').map((s) => s.date))
  return WEEKDAYS.map((_, i) => {
    const date = addDays(start, i)
    const iso = toISODate(date)
    const workoutId = workoutIdForDate(program, days, date)
    let status: DayStatus
    if (doneDates.has(iso)) status = 'done'
    else if (iso === todayIso) status = 'today'
    else if (!workoutId) status = 'rest'
    else if (iso < todayIso) status = 'missed'
    else status = 'upcoming'
    return { date, iso, workoutId, status }
  })
}

/**
 * The most recent scheduled day this week (before today) that has no finished
 * session, so the Today screen can offer "Do it today" instead of skipping it.
 */
export function missedWorkout(program: Program, days: Weekday[], sessions: Session[], today: Date): WeekDay | null {
  const strip = weekStrip(program, days, sessions, today)
  const todayIso = toISODate(today)
  const missed = strip.filter((d) => d.status === 'missed' && d.iso < todayIso)
  return missed.length ? missed[missed.length - 1] : null
}

/** Next scheduled training day strictly after `today`. */
export function nextTrainingDay(program: Program, days: Weekday[], today: Date): Date | null {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(today, i)
    if (workoutIdForDate(program, days, d)) return d
  }
  return null
}

/** Suggest a program for a number of training days: 1–3 days → full body, 4+ → the first four-day program listed. */
export function suggestProgramId(programs: Program[], dayCount: number): string {
  const sorted = [...programs].sort((a, b) => a.daysPerWeek - b.daysPerWeek)
  let best = sorted[0]
  for (const p of sorted) if (p.daysPerWeek <= Math.max(1, dayCount) && p.daysPerWeek > best.daysPerWeek) best = p
  return best.id
}
