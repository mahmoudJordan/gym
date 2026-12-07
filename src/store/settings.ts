import { create } from 'zustand'
import { DEFAULT_SETTINGS, type Settings } from '../types'
import * as dbApi from '../db'
import { configureFeedback } from '../lib/device'

interface SettingsStore {
  settings: Settings
  loaded: boolean
  load: () => Promise<void>
  update: (patch: Partial<Settings>) => Promise<void>
}

export const useSettings = create<SettingsStore>((set) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    const settings = await dbApi.getSettings()
    configureFeedback(settings)
    set({ settings, loaded: true })
  },
  update: async (patch) => {
    const settings = await dbApi.saveSettings(patch)
    configureFeedback(settings)
    set({ settings })
  },
}))
