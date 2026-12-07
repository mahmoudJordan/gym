// Thin fetch layer for the LiftDay server. Paths are relative so the app works
// at the site root and under a sub-path (e.g. https://host/gym/).
import type { Session, SetLog, Settings } from '../types'

export interface ApiUser {
  id: string
  email: string
}

export interface SyncOp {
  type: 'session' | 'set' | 'settings'
  op: 'put' | 'delete'
  id?: string
  data?: unknown
}

export interface PullResult {
  settings: Partial<Settings> | null
  sessions: Session[]
  setLogs: SetLog[]
  deleted: { sessions: string[]; setLogs: string[] }
  pulledAt: number
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL(`api/${path}`, document.baseURI).toString()
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    ...init,
  })
  const text = await res.text()
  const body = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  if (!res.ok) throw new ApiError(res.status, String(body.error ?? res.statusText))
  return body as T
}

export const api = {
  me: () => call<{ user: ApiUser; counts: { sessions: number; sets: number } }>('auth/me'),
  signup: (email: string, password: string) => call<{ user: ApiUser }>('auth/signup', { method: 'POST', body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) => call<{ user: ApiUser }>('auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => call<{ ok: true }>('auth/logout', { method: 'POST' }),
  push: (ops: SyncOp[]) => call<{ ok: true; applied: number }>('sync/push', { method: 'POST', body: JSON.stringify({ ops }) }),
  pull: () => call<PullResult>('sync/pull'),
}
