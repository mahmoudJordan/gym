import { useState, type FormEvent } from 'react'
import { useAuth } from '../store/auth'
import { Button } from './Button'

/** Create account / sign in form, shared by the Account screen and onboarding. */
export function AccountForm({ onSuccess }: { onSuccess?: (mode: 'login' | 'signup') => void }) {
  const error = useAuth((s) => s.error)
  const login = useAuth((s) => s.login)
  const signup = useAuth((s) => s.signup)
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
      onSuccess?.(mode)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full h-14 px-4 rounded-2xl bg-card-2 text-ink text-lg font-medium placeholder:text-muted outline-none focus:ring-2 focus:ring-volt'

  return (
    <>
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
  )
}
