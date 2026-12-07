import { useEffect } from 'react'
import confetti from 'canvas-confetti'
import { AnimatePresence, motion } from 'framer-motion'
import { useWorkout } from '../store/workout'
import { prefersReducedMotion } from '../lib/device'
import { IconTrophy } from './Icons'

/** Confetti burst plus a toast for personal records and finished workouts. Respects reduced motion. */
export function Celebration() {
  const celebration = useWorkout((s) => s.celebration)
  const clear = useWorkout((s) => s.clearCelebration)

  useEffect(() => {
    if (!celebration) return
    if (!prefersReducedMotion()) {
      try {
        const big = celebration.kind === 'finish'
        confetti({
          particleCount: big ? 160 : 90,
          spread: big ? 100 : 70,
          startVelocity: 40,
          origin: { y: 0.65 },
          colors: ['#C6FF3D', '#F4F4F8', '#9CCF2A'],
          disableForReducedMotion: true,
          zIndex: 100,
        })
      } catch {
        /* no canvas */
      }
    }
    const t = setTimeout(clear, 2600)
    return () => clearTimeout(t)
  }, [celebration, clear])

  return (
    <AnimatePresence>
      {celebration && (
        <motion.div
          role="status"
          className="fixed top-4 left-1/2 z-[60] w-[calc(100%-32px)] max-w-[398px] card bg-volt text-bg p-4 flex items-center gap-3 shadow-2xl"
          style={{ x: '-50%' }}
          initial={{ y: -80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -80, opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={clear}
        >
          <IconTrophy size={32} strokeWidth={2.4} />
          <div>
            <div className="display text-2xl leading-none">{celebration.title}</div>
            <div className="font-semibold text-sm mt-1 opacity-80">{celebration.detail}</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
