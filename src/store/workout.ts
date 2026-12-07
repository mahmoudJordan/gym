// Active workout state. Every action is persisted through the db module so a
// refresh, a locked phone or a closed tab resumes at the same set.
import { create } from 'zustand'
import type { SetLog, Settings, Workout, WorkoutItem } from '../types'
import * as dbApi from '../db'
import type { ActiveWorkoutState, RecordHit } from '../db'
import { getExercise } from '../data'
import { detectRecords, suggestForSet } from '../lib/progression'
import { round3, stepKgFor } from '../lib/units'
import { vibrate } from '../lib/device'

type Active = Omit<ActiveWorkoutState, 'id'>

export interface Celebration {
  kind: 'record' | 'finish'
  title: string
  detail: string
}

interface WorkoutStore {
  active: Active | null
  sets: SetLog[]
  lastSets: Record<string, SetLog[]>
  hydrated: boolean
  celebration: Celebration | null
  finishedSessionId: string | null
  justLoggedSetId: string | null

  hydrate: () => Promise<void>
  start: (workout: Workout, settings: Settings) => Promise<void>
  setDraft: (patch: Partial<{ weightKg: number; reps: number }>) => void
  stepWeight: (dir: 1 | -1, units: Settings['units']) => void
  stepReps: (dir: 1 | -1) => void
  logSet: (settings: Settings) => Promise<void>
  undoSet: (setId: string) => Promise<void>
  editSet: (setId: string, patch: { weightKg: number; reps: number }) => Promise<void>
  goTo: (index: number) => void
  next: () => void
  prev: () => void
  toggleSkip: (exerciseId: string) => void
  reorder: (from: number, to: number) => void
  swap: (index: number, altExerciseId: string) => Promise<void>
  /** Push an exercise to the end of the workout (machine busy, need a breather). */
  delay: (index: number) => void
  /** Delete this session's sets for an exercise and start it again from set 1. */
  restart: (index: number) => Promise<void>
  adjustRest: (deltaSeconds: number) => void
  endRest: () => void
  abandon: () => Promise<void>
  finish: () => Promise<string>
  clearCelebration: () => void
  clearFinished: () => void
}

export function doneCount(sets: SetLog[], exerciseId: string): number {
  return sets.filter((s) => s.exerciseId === exerciseId).length
}

function isItemDone(sets: SetLog[], item: WorkoutItem): boolean {
  return doneCount(sets, item.exerciseId) >= item.sets
}

/** Index of the next item (after `from`) that is neither finished nor skipped. */
export function nextOpenIndex(active: Active, sets: SetLog[], from: number): number | null {
  const n = active.items.length
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n
    const item = active.items[i]
    if (!active.skipped.includes(item.exerciseId) && !isItemDone(sets, item)) return i
  }
  return null
}

function draftFor(active: Active, sets: SetLog[], lastSets: Record<string, SetLog[]>, index: number): Active['draft'] {
  const item = active.items[index]
  if (!item) return null
  const exercise = getExercise(item.exerciseId)
  const setNumber = doneCount(sets, item.exerciseId) + 1
  const own = sets.filter((s) => s.exerciseId === item.exerciseId).sort((a, b) => a.setNumber - b.setNumber)
  const s = suggestForSet(exercise, item, lastSets[item.exerciseId] ?? [], setNumber)
  if (own.length) {
    // Within a session, keep the weight the user is actually lifting; reps follow last session's same set.
    const prev = own[own.length - 1]
    const reps = s.progressed ? prev.reps : s.reps
    return { exerciseId: item.exerciseId, weightKg: prev.weightKg, reps }
  }
  return { exerciseId: item.exerciseId, weightKg: s.weightKg, reps: s.reps }
}

export const useWorkout = create<WorkoutStore>((set, get) => {
  const persist = async (active: Active | null) => {
    if (active) await dbApi.saveActive(active)
    else await dbApi.clearActive()
  }

  const commit = (active: Active) => {
    set({ active })
    void persist(active)
  }

  return {
    active: null,
    sets: [],
    lastSets: {},
    hydrated: false,
    celebration: null,
    finishedSessionId: null,
    justLoggedSetId: null,

    hydrate: async () => {
      const saved = await dbApi.loadActive()
      if (!saved) {
        set({ active: null, sets: [], hydrated: true })
        return
      }
      const session = await dbApi.getSession(saved.sessionId)
      if (!session || session.status !== 'active') {
        await dbApi.clearActive()
        set({ active: null, sets: [], hydrated: true })
        return
      }
      const { id: _id, ...active } = saved
      void _id
      const sets = await dbApi.getSessionSets(active.sessionId)
      const lastSets = await dbApi.getLastSetsMap(active.items.map((i) => i.exerciseId))
      // A rest timer that expired while the tab was closed: resolve it now.
      if (active.rest && active.rest.endsAt <= Date.now()) {
        if (active.rest.advanceTo !== null) active.index = active.rest.advanceTo
        active.rest = null
      }
      if (!active.draft || active.draft.exerciseId !== active.items[active.index]?.exerciseId) {
        active.draft = draftFor(active, sets, lastSets, active.index)
      }
      set({ active, sets, lastSets, hydrated: true })
    },

    start: async (workout, _settings) => {
      void _settings
      const session = await dbApi.startSession(workout.id)
      const lastSets = await dbApi.getLastSetsMap(workout.items.map((i) => i.exerciseId))
      const active: Active = {
        sessionId: session.id,
        workoutId: workout.id,
        startedAt: session.startedAt,
        items: workout.items.map((i) => ({ ...i })),
        skipped: [],
        index: 0,
        draft: null,
        rest: null,
        records: [],
      }
      active.draft = draftFor(active, [], lastSets, 0)
      set({ active, sets: [], lastSets, finishedSessionId: null, celebration: null })
      await persist(active)
    },

    setDraft: (patch) => {
      const { active } = get()
      if (!active?.draft) return
      commit({ ...active, draft: { ...active.draft, ...patch } })
    },

    stepWeight: (dir, units) => {
      const { active } = get()
      if (!active?.draft) return
      const exercise = getExercise(active.draft.exerciseId)
      const step = stepKgFor(exercise.weightStepKg || 2.5, units)
      const weightKg = Math.max(0, round3(active.draft.weightKg + dir * step))
      vibrate(8)
      commit({ ...active, draft: { ...active.draft, weightKg } })
    },

    stepReps: (dir) => {
      const { active } = get()
      if (!active?.draft) return
      const exercise = getExercise(active.draft.exerciseId)
      const step = exercise.kind === 'timed' ? 5 : 1
      const reps = Math.max(exercise.kind === 'timed' ? 5 : 1, active.draft.reps + dir * step)
      vibrate(8)
      commit({ ...active, draft: { ...active.draft, reps } })
    },

    logSet: async (settings) => {
      const { active, sets, lastSets } = get()
      if (!active?.draft) return
      const item = active.items[active.index]
      const exercise = getExercise(item.exerciseId)
      const setNumber = doneCount(sets, item.exerciseId) + 1
      const prior = await dbApi.getExerciseSets(item.exerciseId, active.sessionId)
      const records = detectRecords(active.draft, prior, exercise)
      const logged = await dbApi.logSet({
        sessionId: active.sessionId,
        exerciseId: item.exerciseId,
        setNumber,
        weightKg: exercise.kind === 'weighted' ? active.draft.weightKg : 0,
        reps: active.draft.reps,
      })
      const nextSets = [...sets, logged]
      const next: Active = { ...active, records: [...active.records] }
      let celebration: Celebration | null = null
      if (records.heaviest || records.best1rm) {
        const hit: RecordHit = { exerciseId: item.exerciseId, setId: logged.id, ...records, weightKg: logged.weightKg, reps: logged.reps }
        next.records.push(hit)
        celebration = {
          kind: 'record',
          title: records.heaviest ? 'New heaviest lift' : 'New estimated 1RM',
          detail: exercise.name,
        }
        vibrate([30, 40, 30, 40, 60])
      } else {
        vibrate(15)
      }

      const restSeconds = item.restSeconds || settings.defaultRestSeconds
      if (setNumber < item.sets) {
        next.draft = draftFor(next, nextSets, lastSets, active.index)
        next.rest = { endsAt: Date.now() + restSeconds * 1000, totalSeconds: restSeconds, nextLabel: `Set ${setNumber + 1} of ${item.sets} · ${exercise.name}`, advanceTo: null }
      } else {
        const nextIdx = nextOpenIndex(next, nextSets, active.index)
        if (nextIdx === null) {
          // Last set of the last exercise: no rest, straight to the summary.
          set({ active: next, sets: nextSets, celebration, justLoggedSetId: logged.id })
          await persist(next)
          await get().finish()
          return
        }
        const nextEx = getExercise(next.items[nextIdx].exerciseId)
        next.rest = { endsAt: Date.now() + restSeconds * 1000, totalSeconds: restSeconds, nextLabel: `Next: ${nextEx.name}`, advanceTo: nextIdx }
        next.draft = draftFor(next, nextSets, lastSets, nextIdx)
      }
      set({ active: next, sets: nextSets, celebration, justLoggedSetId: logged.id })
      await persist(next)
    },

    undoSet: async (setId) => {
      const { active, sets, lastSets } = get()
      if (!active) return
      await dbApi.deleteSet(setId)
      const nextSets = sets.filter((s) => s.id !== setId)
      const records = active.records.filter((r) => r.setId !== setId)
      const next: Active = { ...active, records, rest: null }
      next.draft = draftFor(next, nextSets, lastSets, next.index)
      vibrate(10)
      set({ active: next, sets: nextSets })
      await persist(next)
    },

    editSet: async (setId, patch) => {
      const { sets } = get()
      await dbApi.updateSet(setId, patch)
      vibrate(10)
      set({ sets: sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) })
    },

    goTo: (index) => {
      const { active, sets, lastSets } = get()
      if (!active || index < 0 || index >= active.items.length) return
      const next: Active = { ...active, index, rest: null }
      next.draft = draftFor(next, sets, lastSets, index)
      commit(next)
    },
    next: () => {
      const { active } = get()
      if (active) get().goTo(Math.min(active.items.length - 1, active.index + 1))
    },
    prev: () => {
      const { active } = get()
      if (active) get().goTo(Math.max(0, active.index - 1))
    },

    toggleSkip: (exerciseId) => {
      const { active } = get()
      if (!active) return
      const skipped = active.skipped.includes(exerciseId)
        ? active.skipped.filter((id) => id !== exerciseId)
        : [...active.skipped, exerciseId]
      vibrate(8)
      commit({ ...active, skipped })
    },

    reorder: (from, to) => {
      const { active, sets, lastSets } = get()
      if (!active || from === to || to < 0 || to >= active.items.length) return
      const items = [...active.items]
      const [moved] = items.splice(from, 1)
      items.splice(to, 0, moved)
      const currentId = active.items[active.index].exerciseId
      const index = items.findIndex((i) => i.exerciseId === currentId)
      const next: Active = { ...active, items, index }
      next.draft = draftFor(next, sets, lastSets, index)
      vibrate(8)
      commit(next)
    },

    swap: async (index, altExerciseId) => {
      const { active, sets } = get()
      if (!active) return
      const items = active.items.map((it, i) => (i === index ? { ...it, exerciseId: altExerciseId } : it))
      const lastSets = { ...get().lastSets, [altExerciseId]: await dbApi.getLastSets(altExerciseId, active.sessionId) }
      const next: Active = { ...active, items }
      if (index === active.index) next.draft = draftFor(next, sets, lastSets, index)
      vibrate(8)
      set({ active: next, lastSets })
      await persist(next)
    },

    delay: (index) => {
      const { active, sets, lastSets } = get()
      if (!active || index < 0 || index >= active.items.length - 1) return
      const currentId = active.items[active.index].exerciseId
      const items = [...active.items]
      const [moved] = items.splice(index, 1)
      items.push(moved)
      const next: Active = { ...active, items, rest: null }
      if (index === active.index) {
        // The following exercise slid into this slot; use it unless it is already finished or skipped.
        const here = items[index]
        const open = !active.skipped.includes(here.exerciseId) && doneCount(sets, here.exerciseId) < here.sets
        next.index = open ? index : (nextOpenIndex(next, sets, index) ?? index)
      } else {
        next.index = items.findIndex((i) => i.exerciseId === currentId)
      }
      next.draft = draftFor(next, sets, lastSets, next.index)
      vibrate(8)
      commit(next)
    },

    restart: async (index) => {
      const { active, sets, lastSets } = get()
      const item = active?.items[index]
      if (!active || !item) return
      const mine = sets.filter((s) => s.exerciseId === item.exerciseId)
      for (const s of mine) await dbApi.deleteSet(s.id)
      const gone = new Set(mine.map((s) => s.id))
      const nextSets = sets.filter((s) => !gone.has(s.id))
      const next: Active = { ...active, records: active.records.filter((r) => !gone.has(r.setId)), rest: null }
      next.draft = draftFor(next, nextSets, lastSets, next.index)
      vibrate(10)
      set({ active: next, sets: nextSets })
      await persist(next)
    },

    adjustRest: (delta) => {
      const { active } = get()
      if (!active?.rest) return
      const endsAt = Math.max(Date.now() + 1000, active.rest.endsAt + delta * 1000)
      vibrate(8)
      commit({ ...active, rest: { ...active.rest, endsAt, totalSeconds: Math.max(5, active.rest.totalSeconds + delta) } })
    },

    endRest: () => {
      const { active } = get()
      if (!active?.rest) return
      const index = active.rest.advanceTo ?? active.index
      commit({ ...active, rest: null, index })
    },

    abandon: async () => {
      const { active } = get()
      if (!active) return
      await dbApi.abandonSession(active.sessionId)
      await dbApi.clearActive()
      set({ active: null, sets: [], celebration: null })
    },

    finish: async () => {
      const { active } = get()
      if (!active) return ''
      await dbApi.finishSession(active.sessionId)
      await dbApi.clearActive()
      vibrate([40, 60, 40, 60, 80])
      set({
        active: null,
        sets: [],
        finishedSessionId: active.sessionId,
        celebration: { kind: 'finish', title: 'Workout complete', detail: 'Nice work. Rest up.' },
      })
      return active.sessionId
    },

    clearCelebration: () => set({ celebration: null }),
    clearFinished: () => set({ finishedSessionId: null }),
  }
})
