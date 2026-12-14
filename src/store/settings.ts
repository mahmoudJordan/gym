import { create } from 'zustand'
import { DEFAULT_SETTINGS, type Settings } from '../types'
import { getProgram } from '../data'
import * as dbApi from '../db'
import { configureFeedback } from '../lib/device'

interface SettingsStore {
  settings: Settings
  loaded: boolean
  load: () => Promise<void>
  update: (patch: Partial<Settings>) => Promise<void>
}

/** Version 1: the gym's 4-day plan became the default program. */
const CONTENT_VERSION = 1

export const useSettings = create<SettingsStore>((set) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    let settings = await dbApi.getSettings()
    // One-time switch for installs (and synced accounts) set up before the gym plan existed.
    // New installs are stamped by their first update(), so their own choice is never overridden.
    if (settings.onboardingDone && (settings.contentVersion ?? 0) < CONTENT_VERSION) {
      const program = getProgram(DEFAULT_SETTINGS.programId)
      settings = await dbApi.saveSettings({ programId: program.id, trainingDays: program.defaultDays, contentVersion: CONTENT_VERSION })
    }
    configureFeedback(settings)
    set({ settings, loaded: true })
  },
  update: async (patch) => {
    const settings = await dbApi.saveSettings({ ...patch, contentVersion: CONTENT_VERSION })
    configureFeedback(settings)
    set({ settings })
  },
}))
