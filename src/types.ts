// Record types from the build plan ("Data model"). The first four are static
// JSON in src/data; the rest are user data in IndexedDB (see src/db).

export type ExerciseKind = 'weighted' | 'bodyweight' | 'timed'

export type AnimationAsset =
  | { type: 'frames'; src: string[] } // two or more stills cross-faded in a loop
  | { type: 'gif'; src: string }
  | { type: 'video'; src: string }
  | { type: 'lottie'; src: string }

export interface Exercise {
  id: string
  name: string
  primaryMuscles: string[]
  secondaryMuscles: string[]
  equipment: string
  cues: string[]
  mistakes: string[]
  animation: AnimationAsset
  weightStepKg: number
  /** Sensible first-session load for a complete beginner (kg). Optional extra, not in the plan. */
  startWeightKg?: number
  kind: ExerciseKind
  alternativeIds: string[]
}

export interface WorkoutItem {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  restSeconds: number
}

export interface Workout {
  id: string
  programId: string
  name: string
  items: WorkoutItem[]
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

/**
 * A program is a rotation of workouts. The user picks which weekdays they can
 * train (Settings.trainingDays); each training day takes the next workout in
 * rotation, continuing across weeks (A B A / B A B for Full Body Starter).
 */
export interface Program {
  id: string
  name: string
  description: string
  bestFor: string
  /** Recommended number of training days per week. */
  daysPerWeek: number
  /** Suggested weekdays, used when the user has not chosen any. */
  defaultDays: Weekday[]
  rotation: { workoutIds: string[] }
}

export type SessionStatus = 'active' | 'done' | 'abandoned'

export interface Session {
  id: string
  workoutId: string
  /** ISO date (YYYY-MM-DD) in local time. */
  date: string
  startedAt: number
  finishedAt?: number
  status: SessionStatus
}

export interface SetLog {
  id: string
  sessionId: string
  exerciseId: string
  setNumber: number
  weightKg: number
  /** Reps, or seconds for timed exercises. */
  reps: number
  completedAt: number
}

export type Units = 'kg' | 'lb'

export interface Settings {
  id: 'settings'
  units: Units
  programId: string
  /** Weekdays the user can train. Workouts rotate over these days. */
  trainingDays: Weekday[]
  defaultRestSeconds: number
  sound: boolean
  vibration: boolean
  onboardingDone: boolean
  /** Bumped when the bundled programs change; see the migration in store/settings.ts. Absent on installs from before it existed. */
  contentVersion?: number
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  units: 'kg',
  programId: 'gym-4-day',
  trainingDays: ['mon', 'tue', 'thu', 'fri'],
  defaultRestSeconds: 90,
  sound: true,
  vibration: true,
  onboardingDone: false,
}
