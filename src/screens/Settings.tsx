import { useRef, useState } from 'react'
import { PROGRAMS } from '../data'
import * as dbApi from '../db'
import { useSettings } from '../store/settings'
import { useWorkout } from '../store/workout'
import { useAuth } from '../store/auth'
import { Link } from 'react-router-dom'
import type { Units } from '../types'
import { Button } from '../components/Button'
import { Sheet } from '../components/Sheet'
import { DayPicker } from '../components/DayPicker'
import { IconMinus, IconPlus } from '../components/Icons'
import { beep, vibrate } from '../lib/device'

export function SettingsScreen() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const active = useWorkout((s) => s.active)
  const user = useAuth((s) => s.user)
  const syncState = useAuth((s) => s.syncState)
  const pending = useAuth((s) => s.pending)
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const exportData = async () => {
    const data = await dbApi.exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `liftday-${data.exportedAt.slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setMessage('Export downloaded.')
  }

  const importData = async (file: File) => {
    try {
      const json = JSON.parse(await file.text())
      const r = await dbApi.importAll(json)
      await useSettings.getState().load()
      await useWorkout.getState().hydrate()
      setMessage(`Imported ${r.sessions} sessions and ${r.sets} sets.`)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Import failed.')
    }
  }

  return (
    <div className="px-4 pt-4 pb-28 safe-top flex flex-col gap-5">
      <h1 className="display text-4xl">Settings</h1>

      <Link to="/account" className="card p-4 flex items-center justify-between btn-press">
        <div>
          <div className="display text-2xl">Account</div>
          <div className="text-ink-2 mt-0.5">
            {user ? `${user.email}${syncState === 'syncing' ? ' · syncing…' : pending ? ` · ${pending} to sync` : ' · synced'}` : 'Sign in to back up and sync your progress'}
          </div>
        </div>
        <span className="text-volt display text-2xl">›</span>
      </Link>

      <Section title="Units">
        <div className="grid grid-cols-2 gap-3">
          {(['kg', 'lb'] as Units[]).map((u) => (
            <button key={u} type="button" aria-pressed={settings.units === u} onClick={() => { vibrate(8); void update({ units: u }) }} className={`tap btn-press h-16 rounded-2xl display text-3xl ${settings.units === u ? 'bg-volt text-bg' : 'bg-card-2'}`}>
              {u}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Default rest" hint="Used when a workout item has no rest time of its own.">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Less rest" className="tap btn-press h-16 w-16 rounded-2xl bg-card-2 flex items-center justify-center" onClick={() => { vibrate(8); void update({ defaultRestSeconds: Math.max(30, settings.defaultRestSeconds - 15) }) }}>
            <IconMinus size={28} strokeWidth={3} />
          </button>
          <div className="flex-1 text-center display text-5xl">{settings.defaultRestSeconds}<span className="text-2xl text-muted ml-1">s</span></div>
          <button type="button" aria-label="More rest" className="tap btn-press h-16 w-16 rounded-2xl bg-card-2 flex items-center justify-center" onClick={() => { vibrate(8); void update({ defaultRestSeconds: Math.min(300, settings.defaultRestSeconds + 15) }) }}>
            <IconPlus size={28} strokeWidth={3} />
          </button>
        </div>
      </Section>

      <Section title="Feedback">
        <Toggle label="Sound at the end of rest" on={settings.sound} onChange={(v) => { void update({ sound: v }); if (v) setTimeout(() => beep(1), 50) }} />
        <Toggle label="Vibration" on={settings.vibration} onChange={(v) => { void update({ vibration: v }); if (v) setTimeout(() => vibrate(30), 50) }} />
      </Section>

      <Section title="Training days" hint="Workouts rotate over the days you pick. Change them any time; history is kept.">
        <DayPicker value={settings.trainingDays} onChange={(d) => { if (d.length) void update({ trainingDays: d }) }} />
      </Section>

      <Section title="Program" hint={active ? 'Finish or leave the current workout to change program.' : undefined}>
        <div className="flex flex-col gap-2">
          {PROGRAMS.map((p) => (
            <button key={p.id} type="button" disabled={!!active} aria-pressed={settings.programId === p.id} onClick={() => { vibrate(8); void update({ programId: p.id }) }} className={`tap btn-press text-left p-4 rounded-2xl disabled:opacity-50 ${settings.programId === p.id ? 'bg-volt text-bg' : 'bg-card-2'}`}>
              <div className="display text-2xl">{p.name} <span className="text-lg opacity-70">· {p.daysPerWeek} days</span></div>
              <div className={`text-sm mt-1 font-medium ${settings.programId === p.id ? 'text-bg/80' : 'text-ink-2'}`}>{p.bestFor}</div>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Your data" hint="Everything is stored on this device only. Export is your backup.">
        <div className="grid grid-cols-2 gap-3">
          <Button size="lg" onClick={exportData}>Export JSON</Button>
          <Button size="lg" onClick={() => fileInput.current?.click()}>Import JSON</Button>
          <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importData(f); e.target.value = '' }} />
        </div>
        <Button variant="danger" size="md" full className="mt-3" onClick={() => setConfirmReset(true)}>Delete all data</Button>
        {message && <p className="text-ink-2 mt-3 font-medium" role="status">{message}</p>}
      </Section>

      <Section title="About">
        <p className="text-ink-2 leading-relaxed">
          LiftDay v1. Exercise photos come from the public-domain <span className="text-ink">free-exercise-db</span> project (Unlicense). No account, no server, no tracking.
        </p>
      </Section>

      <Sheet open={confirmReset} onClose={() => setConfirmReset(false)} title="Delete all data?">
        <p className="text-ink-2">This removes every workout, set and setting from this device. Export first if you want a backup.</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <Button size="lg" onClick={() => setConfirmReset(false)}>Keep</Button>
          <Button variant="danger" size="lg" onClick={async () => { await dbApi.resetAll(); setConfirmReset(false); await useWorkout.getState().hydrate(); await useSettings.getState().load() }}>Delete</Button>
        </div>
      </Sheet>
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="display text-2xl mb-3">{title}</h2>
      {children}
      {hint && <p className="text-muted text-sm mt-3 font-medium">{hint}</p>}
    </section>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => { vibrate(8); onChange(!on) }} className="tap btn-press w-full flex items-center justify-between h-16 px-1 font-semibold text-lg">
      <span>{label}</span>
      <span className={`w-16 h-9 rounded-full p-1 transition-colors ${on ? 'bg-volt' : 'bg-card-3'}`}>
        <span className={`block w-7 h-7 rounded-full bg-bg transition-transform ${on ? 'translate-x-7' : ''}`} />
      </span>
    </button>
  )
}
