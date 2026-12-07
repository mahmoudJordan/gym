import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { Button, IconButton } from '../components/Button'
import { IconChevronLeft } from '../components/Icons'

/** Sign in / create account. Syncs progress across devices; the app still works without one. */
export function Account() {
  const navigate = useNavigate()
  const { user, syncState, lastSyncAt, pending, error, login, signup, logout, sync } = useAuth()
  const [mode, setMode] = useState<'login' | 'signup'>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setFormError(null)
    try {
      if (mode === 'signup') await signup(email, password)
      else await login(email, password)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full h-14 px-4 rounded-2xl bg-card-2 text-ink text-lg font-medium placeholder:text-muted outline-none focus:ring-2 focus:ring-volt'

  return (
    <div className="px-4 pt-4 pb-28 safe-top flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <IconChevronLeft size={26} />
        </IconButton>
        <h1 className="display text-3xl leading-none">Account</h1>
      </div>

      {user ? (
        <>
          <section className="card p-5">
            <div className="text-muted text-sm font-semibold uppercase tracking-wide">Signed in as</div>
            <div className="font-semibold text-lg mt-1 break-all">{user.email}</div>
            <div className="text-ink-2 mt-3">
              {syncState === 'syncing' && 'Syncing…'}
              {syncState === 'offline' && 'Offline. Changes will sync when you are back online.'}
              {syncState === 'error' && `Sync problem: ${error ?? 'unknown'}`}
              {syncState === 'idle' && (lastSyncAt ? `Synced ${new Date(lastSyncAt).toLocaleTimeString()}` : 'Not synced yet')}
              {pending > 0 && ` · ${pending} change${pending > 1 ? 's' : ''} waiting`}
            </div>
            <div className="grid grid-cols-2 gap-3 mt-4">
              <Button size="lg" onClick={() => void sync()} disabled={syncState === 'syncing'}>Sync now</Button>
              <Button variant="danger" size="lg" onClick={async () => { await logout(); navigate('/') }}>Sign out</Button>
            </div>
          </section>
          <p className="text-muted text-sm px-1">Your workouts stay on this phone too. Sign in on another device with the same account to see them there.</p>
        </>
      ) : (
        <>
          <section className="card p-5">
            <h2 className="display text-2xl">Back up and sync</h2>
            <p className="text-ink-2 mt-1">Create a free account to keep your workouts safe and use them on any device. No account is needed to train.</p>
          </section>
          <div className="grid grid-cols-2 gap-2">
            {(['signup', 'login'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`tap btn-press h-14 rounded-2xl font-semibold ${mode === m ? 'bg-volt text-bg' : 'bg-card-2'}`}>
                {m === 'signup' ? 'Create account' : 'Sign in'}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="card p-4 flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-ink-2">Email</span>
              <input className={input} type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-ink-2">Password {mode === 'signup' && <span className="text-muted">(8+ characters)</span>}</span>
              <input className={input} type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={mode === 'signup' ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </label>
            {(formError || error) && <p className="text-danger font-semibold" role="alert">{formError ?? error}</p>}
            <Button type="submit" variant="primary" size="lg" full disabled={busy}>
              {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
            </Button>
          </form>
        </>
      )}
    </div>
  )
}
