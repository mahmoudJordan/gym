import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { getExercise, getWorkout } from '../data'
import { useSettings } from '../store/settings'
import { doneCount, nextOpenIndex, useWorkout } from '../store/workout'
import { formatLastTime, suggestForSet, summarizeLastTime } from '../lib/progression'
import { displayStep, formatWeight, fromDisplay, toDisplay } from '../lib/units'
import { beep, keepWakeLockAlive, primeAudio, releaseWakeLock, requestWakeLock, vibrate } from '../lib/device'
import { AnimationPlayer } from '../components/AnimationPlayer'
import { Stepper } from '../components/Stepper'
import { NumPad } from '../components/NumPad'
import { Sheet } from '../components/Sheet'
import { Button, IconButton } from '../components/Button'
import { TimerRing } from '../components/TimerRing'
import { ExerciseInfo } from '../components/ExerciseInfo'
import { IconCheck, IconClose, IconDown, IconLater, IconList, IconSwap, IconUndo, IconUp } from '../components/Icons'
import type { SetLog } from '../types'

type PadTarget = 'weight' | 'reps' | null

/** Workout mode: one exercise at a time, full screen, no tab bar. */
export function WorkoutScreen() {
  const navigate = useNavigate()
  const settings = useSettings((s) => s.settings)
  const active = useWorkout((s) => s.active)
  const sets = useWorkout((s) => s.sets)
  const lastSets = useWorkout((s) => s.lastSets)
  const hydrated = useWorkout((s) => s.hydrated)
  const finishedSessionId = useWorkout((s) => s.finishedSessionId)
  const store = useWorkout.getState

  const [pad, setPad] = useState<PadTarget>(null)
  const [showInfo, setShowInfo] = useState(false)
  const [showList, setShowList] = useState(false)
  const [showLeave, setShowLeave] = useState(false)
  const [editing, setEditing] = useState<SetLog | null>(null)
  const [dir, setDir] = useState(1)
  const [showSwap, setShowSwap] = useState(false)
  const [showRestart, setShowRestart] = useState(false)

  useEffect(() => {
    // finishedSessionId is reset by the next start(); clearing it here could race the redirect home.
    if (finishedSessionId) navigate(`/summary/${finishedSessionId}`, { replace: true })
  }, [finishedSessionId, navigate])

  useEffect(() => {
    if (hydrated && !active && !finishedSessionId) navigate('/', { replace: true })
  }, [hydrated, active, finishedSessionId, navigate])

  useEffect(() => {
    void requestWakeLock()
    const stop = keepWakeLockAlive()
    return () => {
      stop()
      void releaseWakeLock()
    }
  }, [])

  if (!active || !active.draft) return null

  const workout = getWorkout(active.workoutId)
  const item = active.items[active.index]
  const exercise = getExercise(item.exerciseId)
  const done = doneCount(sets, item.exerciseId)
  const itemDone = done >= item.sets
  const setNumber = Math.min(done + 1, item.sets)
  const ownSets = sets.filter((s) => s.exerciseId === item.exerciseId).sort((a, b) => a.setNumber - b.setNumber)
  const last = summarizeLastTime(lastSets[item.exerciseId] ?? [])
  const suggestion = suggestForSet(exercise, item, lastSets[item.exerciseId] ?? [], 1)
  const showHint = suggestion.progressed && done === 0

  const liveItems = active.items.filter((i) => !active.skipped.includes(i.exerciseId))
  const totalSets = liveItems.reduce((n, i) => n + i.sets, 0)
  const doneSets = liveItems.reduce((n, i) => n + Math.min(i.sets, doneCount(sets, i.exerciseId)), 0)
  const isLastSetOfWorkout = !itemDone && setNumber === item.sets && nextOpenIndex(active, sets, active.index) === null

  const go = (i: number) => {
    setDir(i > active.index ? 1 : -1)
    store().goTo(i)
  }
  const onDone = () => {
    primeAudio()
    if (itemDone) {
      const n = nextOpenIndex(active, sets, active.index)
      if (n === null) void store().finish()
      else go(n)
      return
    }
    void store().logSet(settings)
  }

  const fmtW = (kg: number) => formatWeight(kg, settings.units)
  const weightText = formatWeight(active.draft.weightKg, settings.units, false)
  const repsLabel = exercise.kind === 'timed' ? 'Seconds' : 'Reps'

  return (
    <div className="phone min-h-dvh flex flex-col safe-top overflow-x-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 pt-3">
        <IconButton label="Leave workout" onClick={() => setShowLeave(true)}>
          <IconClose size={24} />
        </IconButton>
        <div className="flex-1 text-center min-w-0">
          <div className="text-muted text-sm font-semibold" data-testid="set-counter">{workout?.name} · Set {setNumber} of {item.sets}</div>
          <div className="display text-2xl leading-none truncate mt-0.5">{exercise.name}</div>
        </div>
        <IconButton label="Exercise list" onClick={() => setShowList(true)}>
          <IconList size={24} />
        </IconButton>
      </div>
      <div className="mx-3 mt-3 h-2 rounded-full bg-card-2 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={totalSets} aria-valuenow={doneSets} aria-label="Workout progress">
        <div className="h-full bg-volt rounded-full transition-[width] duration-300" style={{ width: `${totalSets ? (doneSets / totalSets) * 100 : 0}%` }} />
      </div>

      {/* Swipeable exercise body */}
      <div className="flex-1 relative pb-[112px]">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={`${active.index}-${item.exerciseId}`}
            custom={dir}
            variants={{ enter: (d: number) => ({ x: d * 60, opacity: 0 }), center: { x: 0, opacity: 1 }, exit: (d: number) => ({ x: -d * 60, opacity: 0 }) }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.15}
            onDragEnd={(_, info) => {
              if (info.offset.x < -70 && active.index < active.items.length - 1) go(active.index + 1)
              else if (info.offset.x > 70 && active.index > 0) go(active.index - 1)
            }}
            className="px-3 pt-3 flex flex-col gap-3"
          >
            <button type="button" aria-label={`How to do ${exercise.name}`} onClick={() => { vibrate(6); setShowInfo(true) }} className="btn-press text-left">
              <AnimationPlayer animation={exercise.animation} alt={exercise.name} className="h-[176px] w-full" />
            </button>

            <div className="grid grid-cols-4 gap-2">
              <ActionButton label="Switch" onClick={() => setShowSwap(true)} disabled={done > 0 || exercise.alternativeIds.length === 0}><IconSwap size={20} /></ActionButton>
              <ActionButton label="Later" onClick={() => { setDir(1); store().delay(active.index) }} disabled={active.index >= active.items.length - 1}><IconLater size={20} /></ActionButton>
              <ActionButton label="Restart" onClick={() => setShowRestart(true)} disabled={done === 0}><IconUndo size={20} /></ActionButton>
              <ActionButton label="Jump" onClick={() => setShowList(true)}><IconList size={20} /></ActionButton>
            </div>

            <div className="px-1 text-ink-2 font-medium">
              {last ? (
                <>Last time <span className="text-ink font-semibold">{formatLastTime(last, exercise, fmtW)}</span></>
              ) : (
                <>First time · start light and nail the form</>
              )}
              {showHint && <div className="text-volt font-semibold mt-0.5">Every set hit {item.repMax} last time. Go up!</div>}
            </div>

            {ownSets.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1">
                {ownSets.map((s) => (
                  <motion.button
                    key={s.id}
                    type="button"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.25 }}
                    onClick={() => { vibrate(6); setEditing(s) }}
                    aria-label={`Edit set ${s.setNumber}`}
                    className="tap btn-press h-14 px-4 rounded-2xl bg-card-2 flex items-center gap-2 font-semibold"
                  >
                    <span className="w-6 h-6 rounded-full bg-volt text-bg flex items-center justify-center"><IconCheck size={16} strokeWidth={3.5} /></span>
                    {exercise.kind === 'weighted' ? `${formatWeight(s.weightKg, settings.units, false)} × ${s.reps}` : exercise.kind === 'timed' ? `${s.reps} s` : `${s.reps} reps`}
                  </motion.button>
                ))}
              </div>
            )}

            {!itemDone ? (
              <>
                {exercise.kind === 'weighted' && (
                  <Stepper
                    label="Weight"
                    value={weightText}
                    unit={settings.units}
                    hint={showHint ? `+${displayStep(exercise.weightStepKg, settings.units)} ${settings.units}` : undefined}
                    onMinus={() => store().stepWeight(-1, settings.units)}
                    onPlus={() => store().stepWeight(1, settings.units)}
                    onTapValue={() => setPad('weight')}
                  />
                )}
                <Stepper
                  label={repsLabel}
                  value={String(active.draft.reps)}
                  hint={item.repMin === item.repMax ? `target ${item.repMax}` : `target ${item.repMin}–${item.repMax}`}
                  onMinus={() => store().stepReps(-1)}
                  onPlus={() => store().stepReps(1)}
                  onTapValue={() => setPad('reps')}
                />
              </>
            ) : (
              <div className="card p-5 text-center">
                <div className="display text-3xl text-volt">All sets done</div>
                <div className="text-ink-2 mt-1">Tap a set above to edit it, or move on.</div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Done button, bottom of the screen, one thumb */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] p-3 safe-bottom bg-gradient-to-t from-bg via-bg/95 to-transparent">
        <Button variant="primary" size="xl" full className="display" onClick={onDone} silent data-testid="done">
          {itemDone ? (nextOpenIndex(active, sets, active.index) === null ? 'Finish workout' : 'Next exercise') : isLastSetOfWorkout ? 'Done · Finish' : 'Done'}
        </Button>
      </div>

      {/* Rest timer */}
      <AnimatePresence>
        {active.rest && <RestOverlay key={active.rest.nextLabel} endsAt={active.rest.endsAt} total={active.rest.totalSeconds} nextLabel={active.rest.nextLabel} />}
      </AnimatePresence>

      <NumPad
        open={pad !== null}
        title={pad === 'weight' ? `Weight (${settings.units})` : repsLabel}
        initial={pad === 'weight' ? Math.round(toDisplay(active.draft.weightKg, settings.units) * 10) / 10 : active.draft.reps}
        allowDecimal={pad === 'weight'}
        onClose={() => setPad(null)}
        onSubmit={(v) => (pad === 'weight' ? store().setDraft({ weightKg: fromDisplay(v, settings.units) }) : store().setDraft({ reps: Math.max(1, Math.round(v)) }))}
      />

      <Sheet open={showInfo} onClose={() => setShowInfo(false)} title={exercise.name} tall>
        <ExerciseInfo exercise={exercise} showHistoryLink={false} />
      </Sheet>

      <ExerciseListSheet open={showList} onClose={() => setShowList(false)} onGo={(i) => { setShowList(false); go(i) }} />

      <EditSetSheet set={editing} exercise={exercise} onClose={() => setEditing(null)} />

      <SwapSheet index={showSwap ? active.index : null} onClose={() => setShowSwap(false)} />

      <Sheet open={showRestart} onClose={() => setShowRestart(false)} title={`Restart ${exercise.name}?`}>
        <p className="text-ink-2">This deletes the {done} {done === 1 ? 'set' : 'sets'} you logged for this exercise today and starts again from set 1.</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <Button size="lg" onClick={() => setShowRestart(false)}>Cancel</Button>
          <Button variant="danger" size="lg" onClick={async () => { await store().restart(active.index); setShowRestart(false) }}>Restart</Button>
        </div>
      </Sheet>

      <Sheet open={showLeave} onClose={() => setShowLeave(false)} title="Leave workout?">
        <p className="text-ink-2">Your logged sets are saved. You can resume from the Today screen.</p>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <Button size="lg" onClick={() => setShowLeave(false)}>Keep going</Button>
          <Button variant="primary" size="lg" onClick={() => { setShowLeave(false); navigate('/') }}>Leave</Button>
        </div>
        <Button variant="danger" full className="mt-3" onClick={async () => { await store().abandon(); navigate('/') }}>Discard this workout</Button>
      </Sheet>
    </div>
  )
}

function ActionButton({ label, children, ...rest }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <Button className="!h-14 !px-1 flex-col !gap-0.5 !text-xs" {...rest}>
      {children}
      {label}
    </Button>
  )
}

function SwapSheet({ index, onClose }: { index: number | null; onClose: () => void }) {
  const active = useWorkout((s) => s.active)
  const store = useWorkout.getState
  const item = active && index !== null ? active.items[index] : null
  const alts = item && active ? getExercise(item.exerciseId).alternativeIds.filter((id) => !active.items.some((i) => i.exerciseId === id)) : []
  return (
    <Sheet open={item !== null} onClose={onClose} title="Swap for">
      <ul className="flex flex-col gap-2">
        {alts.map((id) => {
          const alt = getExercise(id)
          return (
            <li key={id}>
              <button type="button" className="tap btn-press w-full card bg-card-2 p-3 flex items-center gap-3 text-left" onClick={async () => { await store().swap(index!, id); onClose() }}>
                <img src={alt.animation.type === 'frames' ? alt.animation.src[0] : ''} alt="" className="w-14 h-14 rounded-xl object-cover bg-white" />
                <div>
                  <div className="font-semibold">{alt.name}</div>
                  <div className="text-sm text-ink-2 capitalize">{alt.equipment}</div>
                </div>
              </button>
            </li>
          )
        })}
        {alts.length === 0 && <li className="text-muted">No alternative available.</li>}
      </ul>
    </Sheet>
  )
}

function RestOverlay({ endsAt, total, nextLabel }: { endsAt: number; total: number; nextLabel: string }) {
  const [now, setNow] = useState(Date.now())
  const fired = useRef(false)
  const store = useWorkout.getState
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [])
  const remaining = (endsAt - now) / 1000
  useEffect(() => {
    if (remaining <= 0 && !fired.current) {
      fired.current = true
      beep(3)
      vibrate([200, 100, 200, 100, 300])
      // Not cleaned up on purpose: the effect re-runs every tick and must not cancel the hand-off.
      setTimeout(() => store().endRest(), 700)
    }
  }, [remaining, store])

  return (
    <motion.div
      className="fixed inset-0 z-40 bg-bg flex flex-col items-center safe-top"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      role="dialog"
      aria-label="Rest timer"
    >
      <div className="w-full max-w-[430px] flex-1 flex flex-col items-center px-4 pt-10">
        <div className="text-muted font-semibold uppercase tracking-wide">Rest</div>
        <div className="mt-6">
          <TimerRing remaining={remaining} total={total} />
        </div>
        <div className="mt-8 card px-5 py-4 w-full text-center">
          <div className="text-muted text-sm font-semibold uppercase tracking-wide">Up next</div>
          <div className="display text-2xl mt-1">{nextLabel}</div>
        </div>
      </div>
      <div className="w-full max-w-[430px] p-4 safe-bottom flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Button size="lg" onClick={() => store().adjustRest(-15)}>−15 s</Button>
          <Button size="lg" onClick={() => store().adjustRest(15)}>+15 s</Button>
        </div>
        <Button variant="primary" size="xl" full className="display" onClick={() => store().endRest()} data-testid="skip-rest">
          Skip rest
        </Button>
      </div>
    </motion.div>
  )
}

function ExerciseListSheet({ open, onClose, onGo }: { open: boolean; onClose: () => void; onGo: (i: number) => void }) {
  const active = useWorkout((s) => s.active)
  const sets = useWorkout((s) => s.sets)
  const store = useWorkout.getState
  const [swapFor, setSwapFor] = useState<number | null>(null)
  if (!active) return null

  return (
    <>
      <Sheet open={open && swapFor === null} onClose={onClose} title="Exercises">
        <ul className="flex flex-col gap-2">
          {active.items.map((it, i) => {
            const ex = getExercise(it.exerciseId)
            const n = doneCount(sets, it.exerciseId)
            const skipped = active.skipped.includes(it.exerciseId)
            const current = i === active.index
            return (
              <li key={`${i}-${it.exerciseId}`} className={`card bg-card-2 p-3 flex items-center gap-2 ${current ? 'ring-2 ring-volt' : ''} ${skipped ? 'opacity-50' : ''}`}>
                <button type="button" className="tap flex-1 text-left min-w-0" onClick={() => { vibrate(6); onGo(i) }}>
                  <div className="font-semibold truncate">{ex.name}</div>
                  <div className="text-sm text-ink-2">{skipped ? 'Skipped' : n >= it.sets ? 'Done' : `${n} of ${it.sets} sets`}</div>
                </button>
                <IconButton label="Move up" className="bg-card-3 !min-w-12 !w-12" onClick={() => store().reorder(i, i - 1)} disabled={i === 0}><IconUp size={20} /></IconButton>
                <IconButton label="Move down" className="bg-card-3 !min-w-12 !w-12" onClick={() => store().reorder(i, i + 1)} disabled={i === active.items.length - 1}><IconDown size={20} /></IconButton>
                <IconButton label={skipped ? 'Unskip' : 'Skip'} className={`bg-card-3 !min-w-12 !w-12 ${skipped ? 'text-volt' : ''}`} onClick={() => store().toggleSkip(it.exerciseId)}><IconClose size={20} /></IconButton>
                <IconButton label="Swap exercise" className="bg-card-3 !min-w-12 !w-12" onClick={() => setSwapFor(i)} disabled={ex.alternativeIds.length === 0 || n > 0}><IconSwap size={20} /></IconButton>
              </li>
            )
          })}
        </ul>
        <Button variant="primary" size="lg" full className="mt-4" onClick={() => { onClose(); void store().finish() }}>
          Finish workout now
        </Button>
      </Sheet>
      <SwapSheet index={swapFor} onClose={() => setSwapFor(null)} />
    </>
  )
}

function EditSetSheet({ set, exercise, onClose }: { set: SetLog | null; exercise: ReturnType<typeof getExercise>; onClose: () => void }) {
  const units = useSettings((s) => s.settings.units)
  const store = useWorkout.getState
  const [w, setW] = useState(0)
  const [r, setR] = useState(0)
  useEffect(() => {
    if (set) {
      setW(set.weightKg)
      setR(set.reps)
    }
  }, [set])
  if (!set) return <Sheet open={false} onClose={onClose}>{null}</Sheet>
  const stepKg = units === 'kg' ? exercise.weightStepKg || 2.5 : displayStep(exercise.weightStepKg || 2.5, units) * 0.45359237
  const repStep = exercise.kind === 'timed' ? 5 : 1
  return (
    <Sheet open={!!set} onClose={onClose} title={`Set ${set.setNumber}`}>
      <div className="flex flex-col gap-3">
        {exercise.kind === 'weighted' && (
          <Stepper label="Weight" value={formatWeight(w, units, false)} unit={units} onMinus={() => setW(Math.max(0, w - stepKg))} onPlus={() => setW(w + stepKg)} />
        )}
        <Stepper label={exercise.kind === 'timed' ? 'Seconds' : 'Reps'} value={String(r)} onMinus={() => setR(Math.max(1, r - repStep))} onPlus={() => setR(r + repStep)} />
        <div className="grid grid-cols-2 gap-3 mt-2">
          <Button variant="danger" size="lg" onClick={async () => { await store().undoSet(set.id); onClose() }}>
            <IconUndo size={22} /> Undo set
          </Button>
          <Button variant="primary" size="lg" onClick={async () => { await store().editSet(set.id, { weightKg: Math.round(w * 1000) / 1000, reps: r }); onClose() }}>
            Save
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
