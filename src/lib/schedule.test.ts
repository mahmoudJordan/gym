import { describe, expect, it } from 'vitest'
import { missedWorkout, suggestProgramId, trainingDaysOf, weekStrip, workoutIdForDate } from './schedule'
import { PROGRAMS } from '../data'
import type { Session, Weekday } from '../types'

const fullBody = PROGRAMS.find((p) => p.id === 'full-body-starter')!
const upperLower = PROGRAMS.find((p) => p.id === 'upper-lower')!

// Monday 30 Nov 2026 … Sunday 6 Dec 2026
const d = (day: number) => new Date(2026, 10, 30 + day)
const MWF: Weekday[] = ['mon', 'wed', 'fri']

describe('workoutIdForDate', () => {
  it('alternates A B A then B A B across weeks on three days', () => {
    const week1 = [0, 2, 4].map((i) => workoutIdForDate(fullBody, MWF, d(i)))
    const week2 = [7, 9, 11].map((i) => workoutIdForDate(fullBody, MWF, d(i)))
    expect(week1).toEqual(['fbs-a', 'fbs-b', 'fbs-a'])
    expect(week2).toEqual(['fbs-b', 'fbs-a', 'fbs-b'])
    expect(workoutIdForDate(fullBody, MWF, d(1))).toBeNull()
    expect(workoutIdForDate(fullBody, MWF, d(6))).toBeNull()
  })
  it('follows whatever days the user picked', () => {
    const days: Weekday[] = ['tue', 'thu', 'sat', 'sun']
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => workoutIdForDate(upperLower, days, d(i)))).toEqual([
      null, 'ul-upper-1', null, 'ul-lower-1', null, 'ul-upper-2', 'ul-lower-2',
    ])
    expect(workoutIdForDate(upperLower, days, d(8))).toBe('ul-upper-1') // rotation continues next week
  })
  it('keeps rotating on two days a week', () => {
    const days: Weekday[] = ['sat', 'sun']
    const ids = [5, 6, 12, 13, 19, 20].map((i) => workoutIdForDate(upperLower, days, d(i)))
    expect(ids).toEqual(['ul-upper-1', 'ul-lower-1', 'ul-upper-2', 'ul-lower-2', 'ul-upper-1', 'ul-lower-1'])
  })
  it('falls back to the program default days when none are chosen', () => {
    expect(trainingDaysOf(upperLower, [])).toEqual(['mon', 'tue', 'thu', 'fri'])
    expect(trainingDaysOf(fullBody, ['sun', 'mon'])).toEqual(['mon', 'sun']) // Monday-first order
  })
})

describe('weekStrip and missed days', () => {
  const done: Session[] = [{ id: 'x', workoutId: 'fbs-a', date: '2026-11-30', startedAt: 1, status: 'done' }]
  it('marks done, missed, today, upcoming and rest days', () => {
    const strip = weekStrip(fullBody, MWF, done, d(4)) // Friday
    expect(strip.map((s) => s.status)).toEqual(['done', 'rest', 'missed', 'rest', 'today', 'rest', 'rest'])
  })
  it('offers the most recent missed day', () => {
    expect(missedWorkout(fullBody, MWF, done, d(4))?.workoutId).toBe('fbs-b')
    expect(missedWorkout(fullBody, MWF, done, d(1))).toBeNull()
  })
})

describe('suggestProgramId', () => {
  it('suggests full body up to three days and upper/lower from four', () => {
    expect(suggestProgramId(PROGRAMS, 2)).toBe('full-body-starter')
    expect(suggestProgramId(PROGRAMS, 3)).toBe('full-body-starter')
    expect(suggestProgramId(PROGRAMS, 4)).toBe('upper-lower')
    expect(suggestProgramId(PROGRAMS, 6)).toBe('upper-lower')
  })
})
