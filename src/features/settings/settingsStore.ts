import { create } from 'zustand'

/** Whether the settings are open: the cog is in the title bar, the dialog in the main shell. */
export const useSettingsDialog = create<{
  open: boolean
  /** Set when the settings open from a ticket whose project has no repository yet */
  project?: string
  show: (project?: string) => void
  hide: () => void
}>((set) => ({
  open: false,
  project: undefined,
  show: (project) => set({ open: true, project }),
  hide: () => set({ open: false }),
}))
