import { useNavigate, useParams } from 'react-router-dom'
import { findExercise } from '../data'
import { ExerciseInfo } from '../components/ExerciseInfo'
import { IconButton } from '../components/Button'
import { IconChevronLeft } from '../components/Icons'

/** Teach the movement: large animation visible without scrolling, then muscles, cues, mistakes. */
export function ExerciseDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const exercise = findExercise(id)
  if (!exercise) return <div className="p-6 text-ink-2">Unknown exercise.</div>
  return (
    <div className="px-4 pt-4 pb-28 safe-top">
      <div className="flex items-center gap-3 mb-4">
        <IconButton label="Back" onClick={() => navigate(-1)}>
          <IconChevronLeft size={26} />
        </IconButton>
        <h1 className="display text-3xl leading-none">{exercise.name}</h1>
      </div>
      <ExerciseInfo exercise={exercise} />
    </div>
  )
}
