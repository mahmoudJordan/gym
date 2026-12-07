import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { PROGRAMS, WORKOUTS, getExercise } from '../data'
import type { Units, Weekday } from '../types'
import { useSettings } from '../store/settings'
import { Button } from '../components/Button'
import { DayPicker } from '../components/DayPicker'
import { suggestProgramId } from '../lib/schedule'
import { AccountForm } from '../components/AccountForm'

/** First run only: units, available days, confirm program, then an account so workouts reach the server. Skippable with defaults. */
export function Onboarding() {
  const update = useSettings((s) => s.update)
  const [step, setStep] = useState(0)
  const [units, setUnits] = useState<Units>('kg')
  const [days, setDays] = useState<Weekday[]>(['mon', 'wed', 'fri'])
  const [programId, setProgramId] = useState(PROGRAMS[0].id)
  const program = PROGRAMS.find((p) => p.id === programId) ?? PROGRAMS[0]

  const [useDefaults, setUseDefaults] = useState(false)
  const ACCOUNT = 3

  const finish = (mode?: 'login' | 'signup') => {
    // Signing in to an existing account pulls its settings and ends onboarding by itself; keep those.
    if (mode === 'login' && useSettings.getState().settings.onboardingDone) return
    void update(useDefaults ? { onboardingDone: true } : { units, programId, trainingDays: days, onboardingDone: true })
  }
  const skip = () => {
    if (step === ACCOUNT) return finish()
    setUseDefaults(true)
    setStep(ACCOUNT)
  }
  const toStep = (n: number) => {
    if (n === 2) setProgramId(suggestProgramId(PROGRAMS, days.length))
    setStep(n)
  }

  return (
    <div className="phone flex flex-col min-h-dvh safe-top">
      <div className="flex items-center justify-between px-5 pt-5">
        <div className="flex gap-2" role="group" aria-label={`Step ${step + 1} of 4`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-2 rounded-full transition-all ${i === step ? 'w-8 bg-volt' : 'w-2 bg-card-3'}`} />
          ))}
        </div>
        <button type="button" className="tap px-3 text-muted font-semibold" onClick={skip}>
          {step === ACCOUNT ? 'Not now' : 'Skip'}
        </button>
      </div>

      <div className="flex-1 px-5 pt-8 overflow-x-hidden overflow-y-auto">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} transition={{ duration: 0.22 }}>
            {step === 0 && (
              <>
                <h1 className="display text-5xl leading-none">Welcome to<br /><span className="text-volt">LiftDay</span></h1>
                <p className="text-ink-2 mt-4 text-lg">It tells you what to lift today and remembers every weight.</p>
                <h2 className="display text-2xl mt-10 mb-3">How do you count weight?</h2>
                <div className="grid grid-cols-2 gap-3">
                  {(['kg', 'lb'] as Units[]).map((u) => (
                    <button key={u} type="button" aria-pressed={units === u} onClick={() => setUnits(u)} className={`tap btn-press h-24 rounded-2xl display text-4xl ${units === u ? 'bg-volt text-bg' : 'bg-card text-ink'}`}>
                      {u}
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <h1 className="display text-5xl leading-none">Which days can you train?</h1>
                <p className="text-ink-2 mt-4 text-lg">Pick the days that fit your week. Three is plenty to start; you can change this later.</p>
                <div className="mt-8">
                  <DayPicker value={days} onChange={setDays} />
                </div>
                <p className="text-ink-2 mt-5 font-medium">
                  {days.length === 0 && 'Pick at least one day.'}
                  {days.length > 0 && days.length <= 3 && `${days.length} day${days.length > 1 ? 's' : ''} a week: we suggest Full Body Starter.`}
                  {days.length >= 4 && `${days.length} days a week: we suggest Upper / Lower.`}
                </p>
              </>
            )}
            {step === 2 && (
              <>
                <h1 className="display text-5xl leading-none">{program.name}</h1>
                <p className="text-ink-2 mt-4 text-lg">{program.description}</p>
                <div className="grid grid-cols-2 gap-2 mt-5">
                  {PROGRAMS.map((p) => (
                    <button key={p.id} type="button" aria-pressed={programId === p.id} onClick={() => setProgramId(p.id)} className={`tap btn-press h-16 rounded-2xl font-semibold ${programId === p.id ? 'bg-volt text-bg' : 'bg-card-2 text-ink'}`}>
                      {p.name}
                    </button>
                  ))}
                </div>
                <div className="mt-5 flex flex-col gap-2">
                  {WORKOUTS.filter((w) => w.programId === program.id).map((w) => (
                    <div key={w.id} className="card p-4">
                      <div className="display text-xl">{w.name}</div>
                      <div className="text-ink-2 text-sm mt-1 leading-relaxed">{w.items.map((i) => getExercise(i.exerciseId).name).join(' · ')}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {step === ACCOUNT && (
              <div className="flex flex-col gap-4">
                <div>
                  <h1 className="display text-5xl leading-none">Save your progress</h1>
                  <p className="text-ink-2 mt-4 text-lg">Create a free account so every workout is backed up and follows you to a new phone. Without one, your history lives only on this device.</p>
                </div>
                <AccountForm onSuccess={finish} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="px-5 pb-6 pt-3 safe-bottom flex gap-3">
        {step > 0 && (
          <Button size="lg" onClick={() => { setStep(useDefaults ? 0 : step - 1); setUseDefaults(false) }} className={step === ACCOUNT ? 'w-full' : 'w-28'}>
            Back
          </Button>
        )}
        {step !== ACCOUNT && (
          <Button variant="primary" size="lg" full disabled={step === 1 && days.length === 0} onClick={() => toStep(step + 1)}>
            Continue
          </Button>
        )}
      </div>
    </div>
  )
}
