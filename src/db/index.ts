// All storage access lives here so cloud sync can be added later without
// touching screens. Backed by IndexedDB through Dexie.
import Dexie, { type EntityTable } from 'dexie'
import { DEFAULT_SETTINGS, type Session, type SetLog, type Settings, type WorkoutItem } from '../types'
import { newId } from '../lib/device'
import { toISODate } from '../lib/dates'

export interface RecordHit {
  exerciseId: string
  setId: string
  heaviest: boolean
  best1rm: boolean
  weightKg: number
  reps: number
}

/** The in-progress workout, saved after every action so a refresh resumes at the same set. */
export interface ActiveWorkoutState {
  id: 'current'
  sessionId: string
  workoutId: string
  startedAt: number
  /** Items in their current order, with swaps applied. */
  items: WorkoutItem[]
  skipped: string[]
  index: number
  draft: { exerciseId: string; weightKg: number; reps: number } | null
  rest: { endsAt: number; totalSeconds: number; nextLabel: string; advanceTo: number | null } | null
  records: RecordHit[]
}

/** A local change waiting to be pushed to the server (see src/store/auth.ts). */
export interface OutboxEntry {
  id?: number
  type: 'session' | 'set' | 'settings'
  op: 'put' | 'delete'
  recordId: string
  data?: unknown
  createdAt: number
}

class LiftDayDB extends Dexie {
  sessions!: EntityTable<Session, 'id'>
  setLogs!: EntityTable<SetLog, 'id'>
  settings!: EntityTable<Settings, 'id'>
  active!: EntityTable<ActiveWorkoutState, 'id'>
  outbox!: EntityTable<OutboxEntry, 'id'>

  constructor() {
    super('liftday')
    this.version(1).stores({
      sessions: 'id, workoutId, date, status, startedAt',
      // Compound index so "last time" lookups by exercise are instant.
      setLogs: 'id, sessionId, exerciseId, completedAt, [exerciseId+completedAt]',
      settings: 'id',
      active: 'id',
    })
    this.version(2).stores({
      sessions: 'id, workoutId, date, status, startedAt',
      setLogs: 'id, sessionId, exerciseId, completedAt, [exerciseId+completedAt]',
      settings: 'id',
      active: 'id',
      outbox: '++id, createdAt',
    })
  }
}

export const db = new LiftDayDB()

/** Fires 'change' after every user-data write so the sync layer can push without the screens knowing. */
export const dbEvents = new EventTarget()
function notify() {
  dbEvents.dispatchEvent(new Event('change'))
}
async function enqueue(entry: Omit<OutboxEntry, 'id' | 'createdAt'>) {
  await db.outbox.add({ ...entry, createdAt: Date.now() })
  notify()
}

// ---------- Settings ----------

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('settings')
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) }
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings()
  const next = { ...current, ...patch, id: 'settings' as const }
  await db.settings.put(next)
  const { id: _id, onboardingDone: _o, ...synced } = next
  void _id
  void _o
  await enqueue({ type: 'settings', op: 'put', recordId: 'settings', data: synced })
  return next
}

// ---------- Sessions ----------

export async function startSession(workoutId: string, date = new Date()): Promise<Session> {
  const session: Session = {
    id: newId(),
    workoutId,
    date: toISODate(date),
    startedAt: Date.now(),
    status: 'active',
  }
  await db.sessions.put(session)
  await enqueue({ type: 'session', op: 'put', recordId: session.id, data: session })
  return session
}

export async function finishSession(id: string): Promise<void> {
  await db.sessions.update(id, { status: 'done', finishedAt: Date.now() })
  const session = await db.sessions.get(id)
  if (session) await enqueue({ type: 'session', op: 'put', recordId: id, data: session })
}

export async function abandonSession(id: string): Promise<void> {
  const sets = await db.setLogs.where('sessionId').equals(id).count()
  if (sets === 0) {
    await db.sessions.delete(id)
    await enqueue({ type: 'session', op: 'delete', recordId: id })
  } else {
    await db.sessions.update(id, { status: 'abandoned', finishedAt: Date.now() })
    const session = await db.sessions.get(id)
    if (session) await enqueue({ type: 'session', op: 'put', recordId: id, data: session })
  }
}

export async function getSession(id: string): Promise<Session | undefined> {
  return db.sessions.get(id)
}

export async function getFinishedSessions(): Promise<Session[]> {
  return db.sessions.where('status').equals('done').sortBy('startedAt')
}

/** Most recent finished session of a workout, excluding one id (the current session). */
export async function getPreviousSessionOf(workoutId: string, excludeId?: string): Promise<Session | undefined> {
  const list = await db.sessions.where('workoutId').equals(workoutId).and((s) => s.status === 'done' && s.id !== excludeId).toArray()
  list.sort((a, b) => b.startedAt - a.startedAt)
  return list[0]
}

// ---------- Set logs ----------

export async function logSet(input: Omit<SetLog, 'id' | 'completedAt'>): Promise<SetLog> {
  const set: SetLog = { ...input, id: newId(), completedAt: Date.now() }
  await db.setLogs.put(set)
  await enqueue({ type: 'set', op: 'put', recordId: set.id, data: set })
  return set
}

export async function updateSet(id: string, patch: Partial<Pick<SetLog, 'weightKg' | 'reps'>>): Promise<void> {
  await db.setLogs.update(id, patch)
  const set = await db.setLogs.get(id)
  if (set) await enqueue({ type: 'set', op: 'put', recordId: id, data: set })
}

export async function deleteSet(id: string): Promise<void> {
  await db.setLogs.delete(id)
  await enqueue({ type: 'set', op: 'delete', recordId: id })
}

export async function getSessionSets(sessionId: string): Promise<SetLog[]> {
  const sets = await db.setLogs.where('sessionId').equals(sessionId).toArray()
  return sets.sort((a, b) => a.completedAt - b.completedAt)
}

/** All sets of an exercise, oldest first, only from finished sessions plus the given active session. */
export async function getExerciseSets(exerciseId: string, includeSessionId?: string): Promise<SetLog[]> {
  const sets = await db.setLogs.where('exerciseId').equals(exerciseId).sortBy('completedAt')
  if (!sets.length) return []
  const sessionIds = [...new Set(sets.map((s) => s.sessionId))]
  const sessions = await db.sessions.bulkGet(sessionIds)
  const ok = new Set(sessions.filter((s) => s && (s.status === 'done' || s.id === includeSessionId)).map((s) => s!.id))
  return sets.filter((s) => ok.has(s.sessionId))
}

/**
 * "Last time": the sets from the most recent finished session containing the
 * exercise. Excludes the active session so the current workout never shadows it.
 */
export async function getLastSets(exerciseId: string, excludeSessionId?: string): Promise<SetLog[]> {
  const sets = await db.setLogs.where('[exerciseId+completedAt]').between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey]).reverse().toArray()
  const seen = new Set<string>()
  for (const s of sets) {
    if (s.sessionId === excludeSessionId || seen.has(s.sessionId)) continue
    seen.add(s.sessionId)
    const session = await db.sessions.get(s.sessionId)
    if (session?.status === 'done') {
      return sets.filter((x) => x.sessionId === s.sessionId).sort((a, b) => a.setNumber - b.setNumber)
    }
  }
  return []
}

/** Last sets for many exercises at once (Today screen list). */
export async function getLastSetsMap(exerciseIds: string[]): Promise<Record<string, SetLog[]>> {
  const out: Record<string, SetLog[]> = {}
  await Promise.all(exerciseIds.map(async (id) => { out[id] = await getLastSets(id) }))
  return out
}

// ---------- Active workout ----------

export async function saveActive(state: Omit<ActiveWorkoutState, 'id'>): Promise<void> {
  await db.active.put({ ...state, id: 'current' })
}

export async function loadActive(): Promise<ActiveWorkoutState | undefined> {
  return db.active.get('current')
}

export async function clearActive(): Promise<void> {
  await db.active.delete('current')
}

// ---------- Export / import ----------

export interface ExportFile {
  app: 'liftday'
  version: 1
  exportedAt: string
  settings: Settings
  sessions: Session[]
  setLogs: SetLog[]
}

export async function exportAll(): Promise<ExportFile> {
  return {
    app: 'liftday',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: await getSettings(),
    sessions: await db.sessions.toArray(),
    setLogs: await db.setLogs.toArray(),
  }
}

export async function importAll(data: unknown): Promise<{ sessions: number; sets: number }> {
  const file = data as Partial<ExportFile>
  if (!file || file.app !== 'liftday' || !Array.isArray(file.sessions) || !Array.isArray(file.setLogs)) {
    throw new Error('Not a LiftDay export file')
  }
  await db.transaction('rw', db.sessions, db.setLogs, db.settings, db.active, async () => {
    await db.sessions.clear()
    await db.setLogs.clear()
    await db.active.clear()
    await db.sessions.bulkPut(file.sessions!)
    await db.setLogs.bulkPut(file.setLogs!)
    if (file.settings) await db.settings.put({ ...DEFAULT_SETTINGS, ...file.settings, id: 'settings', onboardingDone: true })
  })
  await enqueueAll()
  return { sessions: file.sessions!.length, sets: file.setLogs!.length }
}

export async function resetAll(): Promise<void> {
  await db.transaction('rw', db.sessions, db.setLogs, db.settings, db.active, db.outbox, async () => {
    await db.sessions.clear()
    await db.setLogs.clear()
    await db.settings.clear()
    await db.active.clear()
    await db.outbox.clear()
  })
  notify()
}

// ---------- Sync support (used by src/store/auth.ts) ----------

/** Queue every local record for upload: first sign-in on a device, or after an import. */
export async function enqueueAll(opts: { settings?: boolean } = {}): Promise<void> {
  const [sessions, sets, settings] = await Promise.all([db.sessions.toArray(), db.setLogs.toArray(), getSettings()])
  const now = Date.now()
  const { id: _id, onboardingDone: _o, ...synced } = settings
  void _id
  void _o
  await db.outbox.bulkAdd([
    ...sessions.filter((s) => s.status !== 'active').map((s): OutboxEntry => ({ type: 'session', op: 'put', recordId: s.id, data: s, createdAt: now })),
    ...sets.map((s): OutboxEntry => ({ type: 'set', op: 'put', recordId: s.id, data: s, createdAt: now })),
    ...(opts.settings === false ? [] : [{ type: 'settings', op: 'put', recordId: 'settings', data: synced, createdAt: now } satisfies OutboxEntry]),
  ])
  notify()
}

export async function getOutbox(): Promise<OutboxEntry[]> {
  return db.outbox.orderBy('id').toArray()
}

export async function clearOutbox(ids: number[]): Promise<void> {
  await db.outbox.bulkDelete(ids)
}

export async function outboxCount(): Promise<number> {
  return db.outbox.count()
}

/**
 * Apply the server's state: upsert its records, drop records it has deleted.
 * Records with a pending local change are left alone so the push wins.
 */
export async function applyServerState(data: {
  settings: Partial<Settings> | null
  sessions: Session[]
  setLogs: SetLog[]
  deleted: { sessions: string[]; setLogs: string[] }
}): Promise<void> {
  const pending = await db.outbox.toArray()
  const pendingIds = new Set(pending.map((p) => p.recordId))
  const active = await db.active.get('current')
  await db.transaction('rw', db.sessions, db.setLogs, db.settings, async () => {
    await db.sessions.bulkPut(data.sessions.filter((s) => !pendingIds.has(s.id) && s.id !== active?.sessionId))
    await db.setLogs.bulkPut(data.setLogs.filter((s) => !pendingIds.has(s.id) && s.sessionId !== active?.sessionId))
    await db.sessions.bulkDelete(data.deleted.sessions.filter((id) => !pendingIds.has(id) && id !== active?.sessionId))
    await db.setLogs.bulkDelete(data.deleted.setLogs.filter((id) => !pendingIds.has(id)))
    if (data.settings && !pendingIds.has('settings')) {
      const current = await getSettings()
      await db.settings.put({ ...current, ...data.settings, id: 'settings', onboardingDone: true })
    }
  })
}
