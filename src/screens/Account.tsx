import { useNavigate } from 'react-router-dom'
import { useAuth } from '../store/auth'
import { Button, IconButton } from '../components/Button'
import { AccountForm } from '../components/AccountForm'
import { IconChevronLeft } from '../components/Icons'

/** Sign in / create account. Syncs progress across devices; the app still works without one. */
export function Account() {
  const navigate = useNavigate()
  const { user, syncState, lastSyncAt, pending, error, logout, sync } = useAuth()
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
          <AccountForm />
        </>
      )}
    </div>
  )
}
