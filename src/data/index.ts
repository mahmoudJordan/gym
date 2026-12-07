import type { Exercise, Program, Workout } from '../types'
import exercisesJson from './exercises.json'
import programsJson from './programs.json'
import workoutsJson from './workouts.json'

// Static content. Typed at the boundary so a malformed JSON entry fails `tsc`.
export const EXERCISES: Exercise[] = exercisesJson as Exercise[]
export const PROGRAMS: Program[] = programsJson as Program[]
export const WORKOUTS: Workout[] = workoutsJson as Workout[]

const exerciseById = new Map(EXERCISES.map((e) => [e.id, e]))
const programById = new Map(PROGRAMS.map((p) => [p.id, p]))
const workoutById = new Map(WORKOUTS.map((w) => [w.id, w]))

export function getExercise(id: string): Exercise {
  const e = exerciseById.get(id)
  if (!e) throw new Error(`Unknown exercise: ${id}`)
  return e
}
export function findExercise(id: string): Exercise | undefined {
  return exerciseById.get(id)
}
export function getProgram(id: string): Program {
  return programById.get(id) ?? PROGRAMS[0]
}
export function getWorkout(id: string): Workout | undefined {
  return workoutById.get(id)
}

/** Sanity check at startup: every workout item points to a known exercise. */
export function validateContent(): string[] {
  const problems: string[] = []
  for (const w of WORKOUTS) {
    for (const item of w.items) {
      if (!exerciseById.has(item.exerciseId)) problems.push(`${w.id} → missing exercise ${item.exerciseId}`)
    }
  }
  for (const e of EXERCISES) {
    for (const alt of e.alternativeIds) {
      if (!exerciseById.has(alt)) problems.push(`${e.id} → missing alternative ${alt}`)
    }
  }
  return problems
}
