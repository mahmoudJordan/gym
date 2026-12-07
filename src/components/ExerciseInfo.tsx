import { Link } from 'react-router-dom'
import type { Exercise } from '../types'
import { AnimationPlayer } from './AnimationPlayer'
import { IconProgress } from './Icons'

/** Tutorial content: large animation, muscles, cues, mistakes, link to history. */
export function ExerciseInfo({ exercise, showHistoryLink = true }: { exercise: Exercise; showHistoryLink?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <AnimationPlayer animation={exercise.animation} alt={exercise.name} className="aspect-[4/3] w-full" />
      <div className="flex flex-wrap gap-2">
        {exercise.primaryMuscles.map((m) => (
          <span key={m} className="px-3 py-1.5 rounded-full bg-volt text-bg text-sm font-semibold capitalize">{m}</span>
        ))}
        {exercise.secondaryMuscles.map((m) => (
          <span key={m} className="px-3 py-1.5 rounded-full bg-card-2 text-ink-2 text-sm font-semibold capitalize">{m}</span>
        ))}
        <span className="px-3 py-1.5 rounded-full bg-card-2 text-ink-2 text-sm font-semibold capitalize">{exercise.equipment}</span>
      </div>
      <section>
        <h3 className="display text-xl text-volt mb-2">How to do it</h3>
        <ol className="flex flex-col gap-2">
          {exercise.cues.map((c, i) => (
            <li key={i} className="flex gap-3 text-base leading-snug">
              <span className="display text-xl text-muted w-5 shrink-0">{i + 1}</span>
              <span>{c}</span>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="display text-xl text-danger mb-2">Watch out for</h3>
        <ul className="flex flex-col gap-2">
          {exercise.mistakes.map((m, i) => (
            <li key={i} className="flex gap-3 text-base leading-snug">
              <span className="text-danger shrink-0">✕</span>
              <span>{m}</span>
            </li>
          ))}
        </ul>
      </section>
      {showHistoryLink && (
        <Link to={`/progress/${exercise.id}`} className="tap btn-press flex items-center justify-center gap-2 h-14 rounded-2xl bg-card-2 font-semibold">
          <IconProgress size={22} /> History and records
        </Link>
      )}
    </div>
  )
}
