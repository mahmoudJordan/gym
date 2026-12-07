// Account + sync. Local IndexedDB stays the source of truth for the screens;
// this store pushes the outbox to the server and pulls the server's state back.
import { create } from 'zustand'
import { api, ApiError, type ApiUser, type SyncOp } from '../lib/api'
import * as dbApi from '../db'
import { useSettings } from './settings'
import { useWorkout } from './workout'

type SyncState = 'idle' | 'syncing' | 'offline' | 'error'

interface AuthStore {
  user: ApiUser | null
  /** False until the first /me check completes. */
  checked: boolean
  syncState: SyncState
  lastSyncAt: number | null
  pending: number
  error: string | null

  init: () => Promise<void>
  signup: (email: string, password: string) => Promise<void>
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  sync: () => Promise<void>
}

let debounce: ReturnType<typeof setTimeout> | null = null
let listening = false

export const useAuth = create<AuthStore>((set, get) => {
  const refreshPending = async () => set({ pending: await dbApi.outboxCount() })

  const scheduleSync = () => {
    void refreshPending()
    if (!get().user) return
    if (debounce) clearTimeout(debounce)
    debounce = setTimeout(() => void get().sync(), 1500)
  }

  const listen = () => {
    if (listening) return
    listening = true
    dbApi.dbEvents.addEventListener('change', scheduleSync)
    window.addEventListener('online', () => void get().sync())
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void get().sync()
    })
  }

  /** After a pull, reload the stores that cache data from IndexedDB. */
  const reloadStores = async () => {
    await useSettings.getState().load()
    await useWorkout.getState().hydrate()
  }

  return {
    user: null,
    checked: false,
    syncState: 'idle',
    lastSyncAt: null,
    pending: 0,
    error: null,

    init: async () => {
      listen()
      await refreshPending()
      try {
        const { user } = await api.me()
        set({ user, checked: true })
        void get().sync()
      } catch {
        set({ user: null, checked: true })
      }
    },

    signup: async (email, password) => {
      const { user } = await api.signup(email, password)
      set({ user, error: null })
      await dbApi.enqueueAll() // first device: upload everything logged so far
      await get().sync()
    },

    login: async (email, password) => {
      const { user } = await api.login(email, password)
      set({ user, error: null })
      // Merge this device's workouts into the account, but let the account's settings win:
      // a fresh device must not overwrite the saved program and training days with defaults.
      await dbApi.enqueueAll({ settings: false })
      await get().sync()
    },

    logout: async () => {
      try {
        await api.logout()
      } finally {
        set({ user: null, lastSyncAt: null, syncState: 'idle' })
      }
    },

    sync: async () => {
      if (!get().user || get().syncState === 'syncing') return
      if (!navigator.onLine) {
        set({ syncState: 'offline' })
        return
      }
      set({ syncState: 'syncing', error: null })
      try {
        // Push in batches, oldest first. Each batch is removed from the outbox only after the server accepted it.
        for (;;) {
          const batch = (await dbApi.getOutbox()).slice(0, 500)
          if (!batch.length) break
          const ops: SyncOp[] = batch.map((e) => ({ type: e.type, op: e.op, id: e.recordId, data: e.data }))
          await api.push(ops)
          await dbApi.clearOutbox(batch.map((e) => e.id!))
        }
        const pulled = await api.pull()
        await dbApi.applyServerState(pulled)
        await reloadStores()
        set({ syncState: 'idle', lastSyncAt: Date.now(), pending: await dbApi.outboxCount() })
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          set({ user: null, syncState: 'idle', error: 'Signed out. Sign in again to keep syncing.' })
          return
        }
        set({ syncState: navigator.onLine ? 'error' : 'offline', error: e instanceof Error ? e.message : 'Sync failed', pending: await dbApi.outboxCount() })
      }
    },
  }
})
