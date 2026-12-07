import { Suspense, lazy, useEffect } from 'react'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import { useSettings } from './store/settings'
import { useWorkout } from './store/workout'
import { useAuth } from './store/auth'
import { validateContent } from './data'
import { TabBar } from './components/TabBar'
import { Celebration } from './components/Celebration'
import { Onboarding } from './screens/Onboarding'
import { Today } from './screens/Today'
import { WorkoutScreen } from './screens/Workout'
import { ExerciseDetail } from './screens/ExerciseDetail'
import { SettingsScreen } from './screens/Settings'
import { Account } from './screens/Account'

// Chart-heavy and post-workout screens load on demand to keep the first paint fast.
const Summary = lazy(() => import('./screens/Summary').then((m) => ({ default: m.Summary })))
const Progress = lazy(() => import('./screens/Progress').then((m) => ({ default: m.Progress })))
const ExerciseHistory = lazy(() => import('./screens/ExerciseHistory').then((m) => ({ default: m.ExerciseHistory })))

function Shell() {
  const { pathname } = useLocation()
  const fullScreen = pathname.startsWith('/workout') || pathname.startsWith('/summary')
  return (
    <div className="phone">
      <Suspense fallback={<div className="p-6 text-muted" aria-busy="true" />}>
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/workout" element={<WorkoutScreen />} />
        <Route path="/summary/:sessionId" element={<Summary />} />
        <Route path="/exercise/:id" element={<ExerciseDetail />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/progress/:exerciseId" element={<ExerciseHistory />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/account" element={<Account />} />
        <Route path="*" element={<Today />} />
      </Routes>
      </Suspense>
      {!fullScreen && <TabBar />}
    </div>
  )
}

export default function App() {
  const loaded = useSettings((s) => s.loaded)
  const load = useSettings((s) => s.load)
  const onboardingDone = useSettings((s) => s.settings.onboardingDone)
  const hydrated = useWorkout((s) => s.hydrated)
  const hydrate = useWorkout((s) => s.hydrate)
  const initAuth = useAuth((s) => s.init)

  useEffect(() => {
    void load()
    void hydrate()
    void initAuth()
    if (import.meta.env.DEV) {
      const problems = validateContent()
      if (problems.length) console.warn('Content problems:', problems)
    }
  }, [load, hydrate, initAuth])

  if (!loaded || !hydrated) return <div className="phone" aria-busy="true" />
  if (!onboardingDone) return <Onboarding />

  return (
    <HashRouter>
      <Shell />
      <Celebration />
    </HashRouter>
  )
}
