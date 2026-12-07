import { describe, expect, it } from 'vitest'
import { detectRecords, estimate1RM, formatLastTime, recordsInSession, sessionVolumeKg, suggestForSet, summarizeLastTime, topSetSeries, weeklyStreak } from './progression'
import type { Exercise, Session, SetLog, WorkoutItem } from '../types'

const bench: Exercise = {
  id: 'bench-press', name: 'Bench press', kind: 'weighted', equipment: 'barbell', weightStepKg: 2.5, startWeightKg: 20,
  primaryMuscles: ['chest'], secondaryMuscles: [], cues: [], mistakes: [], animation: { type: 'frames', src: [] }, alternativeIds: [],
}
const squat: Exercise = { ...bench, id: 'squat', name: 'Squat', weightStepKg: 5 }
const plank: Exercise = { ...bench, id: 'plank', name: 'Plank', kind: 'timed', weightStepKg: 0 }
const chinUp: Exercise = { ...bench, id: 'chin-up', name: 'Chin-up', kind: 'bodyweight', weightStepKg: 0 }
const item: WorkoutItem = { exerciseId: 'bench-press', sets: 3, repMin: 8, repMax: 10, restSeconds: 90 }

let n = 0
const set = (weightKg: number, reps: number, setNumber?: number, sessionId = 's1', completedAt?: number): SetLog => {
  n++
  return { id: `set${n}`, sessionId, exerciseId: 'bench-press', setNumber: setNumber ?? n, weightKg, reps, completedAt: completedAt ?? n * 1000 }
}

describe('estimate1RM', () => {
  it('uses weight × (1 + reps / 30)', () => {
    expect(estimate1RM(100, 10)).toBeCloseTo(133.333, 2)
    expect(estimate1RM(60, 1)).toBeCloseTo(62)
  })
  it('is zero for bodyweight or empty sets', () => {
    expect(estimate1RM(0, 10)).toBe(0)
    expect(estimate1RM(50, 0)).toBe(0)
  })
})

describe('summarizeLastTime / formatLastTime', () => {
  it('formats "40 kg × 10, 10, 8"', () => {
    const last = summarizeLastTime([set(40, 10, 1), set(40, 10, 2), set(40, 8, 3)])!
    expect(formatLastTime(last, bench, (kg) => `${kg} kg`)).toBe('40 kg × 10, 10, 8')
  })
  it('orders by set number and takes the top weight', () => {
    const last = summarizeLastTime([set(42.5, 8, 3), set(40, 10, 1), set(40, 10, 2)])!
    expect(last.reps).toEqual([10, 10, 8])
    expect(last.weightKg).toBe(42.5)
  })
  it('formats timed and bodyweight exercises without a weight', () => {
    const last = summarizeLastTime([set(0, 45, 1), set(0, 40, 2)])!
    expect(formatLastTime(last, plank, String)).toBe('45 s, 40 s')
    expect(formatLastTime(last, chinUp, String)).toBe('45, 40 reps')
  })
  it('returns null with no history', () => {
    expect(summarizeLastTime([])).toBeNull()
  })
})

describe('suggestForSet', () => {
  it('starts a new exercise at its start weight and repMin', () => {
    expect(suggestForSet(bench, item, [], 1)).toEqual({ weightKg: 20, reps: 8, progressed: false })
  })
  it('pre-fills the same set number from last session', () => {
    const last = [set(40, 10, 1), set(40, 9, 2), set(40, 8, 3)]
    expect(suggestForSet(bench, item, last, 2)).toEqual({ weightKg: 40, reps: 9, progressed: false })
    expect(suggestForSet(bench, item, last, 3)).toEqual({ weightKg: 40, reps: 8, progressed: false })
  })
  it('adds the weight step when every set hit the top of the range', () => {
    const last = [set(40, 10, 1), set(40, 10, 2), set(40, 10, 3)]
    expect(suggestForSet(bench, item, last, 1)).toEqual({ weightKg: 42.5, reps: 8, progressed: true })
  })
  it('uses the larger step for leg exercises', () => {
    const last = [set(60, 10, 1), set(60, 10, 2), set(60, 10, 3)]
    expect(suggestForSet(squat, item, last, 1).weightKg).toBe(65)
  })
  it('does not progress when a set is missing or short', () => {
    expect(suggestForSet(bench, item, [set(40, 10, 1), set(40, 10, 2)], 1).progressed).toBe(false)
    expect(suggestForSet(bench, item, [set(40, 10, 1), set(40, 10, 2), set(40, 9, 3)], 1).progressed).toBe(false)
  })
  it('progresses reps or seconds for bodyweight and timed exercises', () => {
    const timed: WorkoutItem = { ...item, repMin: 30, repMax: 45 }
    expect(suggestForSet(plank, timed, [set(0, 45, 1), set(0, 45, 2), set(0, 45, 3)], 1)).toEqual({ weightKg: 0, reps: 50, progressed: true })
    expect(suggestForSet(chinUp, item, [set(0, 10, 1), set(0, 10, 2), set(0, 10, 3)], 1)).toEqual({ weightKg: 0, reps: 11, progressed: true })
  })
})

describe('detectRecords', () => {
  const prior = [set(40, 10), set(42.5, 8), set(42.5, 8)]
  it('flags a heavier weight', () => {
    expect(detectRecords({ weightKg: 45, reps: 5 }, prior, bench)).toEqual({ heaviest: true, best1rm: false })
  })
  it('flags a better estimated 1RM at the same weight', () => {
    expect(detectRecords({ weightKg: 42.5, reps: 10 }, prior, bench)).toEqual({ heaviest: false, best1rm: true })
  })
  it('does not re-celebrate a tie', () => {
    expect(detectRecords({ weightKg: 42.5, reps: 8 }, prior, bench)).toEqual({ heaviest: false, best1rm: false })
  })
  it('treats the first ever set as a baseline, not a record', () => {
    expect(detectRecords({ weightKg: 100, reps: 10 }, [], bench)).toEqual({ heaviest: false, best1rm: false })
  })
  it('ignores bodyweight and timed exercises', () => {
    expect(detectRecords({ weightKg: 0, reps: 60 }, [set(0, 30)], plank)).toEqual({ heaviest: false, best1rm: false })
  })
})

describe('recordsInSession', () => {
  it('replays sets in order against earlier ones', () => {
    const old = [set(40, 10, 1, 'old', 1), set(40, 10, 2, 'old', 2)]
    const s1 = set(42.5, 8, 1, 'new', 10)
    const s2 = set(42.5, 8, 2, 'new', 11)
    const s3 = set(45, 6, 3, 'new', 12)
    const r = recordsInSession([s1, s2, s3], { 'bench-press': [...old, s1, s2, s3] }, () => bench)
    expect(r.map((x) => x.set.id)).toEqual([s1.id, s3.id])
  })
})

describe('volume, series and streak', () => {
  it('sums weight × reps', () => {
    expect(sessionVolumeKg([set(40, 10), set(40, 10), set(0, 45)])).toBe(800)
  })
  it('builds a top-set series by session date', () => {
    const sessions: Session[] = [
      { id: 'a', workoutId: 'w', date: '2026-01-05', startedAt: 1, status: 'done' },
      { id: 'b', workoutId: 'w', date: '2026-01-07', startedAt: 2, status: 'done' },
    ]
    const sets = [set(40, 10, 1, 'b'), set(42.5, 8, 2, 'b'), set(37.5, 10, 1, 'a')]
    expect(topSetSeries(sets, sessions)).toEqual([
      { date: '2026-01-05', weightKg: 37.5, reps: 10 },
      { date: '2026-01-07', weightKg: 42.5, reps: 8 },
    ])
  })
  it('counts consecutive weeks with a session', () => {
    const today = new Date(2026, 11, 4) // Friday 4 Dec 2026
    expect(weeklyStreak(['2026-12-02', '2026-11-25', '2026-11-18'], today)).toBe(3)
    expect(weeklyStreak(['2026-11-25', '2026-11-18'], today)).toBe(2) // nothing yet this week still counts last week
    expect(weeklyStreak(['2026-11-18'], today)).toBe(0)
    expect(weeklyStreak([], today)).toBe(0)
  })
})
