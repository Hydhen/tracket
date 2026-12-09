import { create } from 'zustand'

/** What is open over the main shell, and can be opened from the title bar too: the search and the New ticket dialog. */
export const useShell = create<{
  /** What the palette is for: opening a ticket, or picking a root for the tree */
  palette: 'open' | 'tree' | null
  /** The New ticket dialog (Ctrl N) */
  creating: boolean
  setPalette: (palette: 'open' | 'tree' | null) => void
  /** Ctrl K: opens the search, or closes it when it is open */
  togglePalette: () => void
  setCreating: (creating: boolean) => void
  /** Back and Forward through the tickets opened, set by the shell that keeps the history */
  nav: { canBack: boolean; canForward: boolean; back: () => void; forward: () => void }
  setNav: (nav: { canBack: boolean; canForward: boolean; back: () => void; forward: () => void }) => void
}>((set) => ({
  palette: null,
  creating: false,
  setPalette: (palette) => set({ palette }),
  togglePalette: () => set((s) => ({ palette: s.palette ? null : 'open' })),
  setCreating: (creating) => set({ creating }),
  nav: { canBack: false, canForward: false, back: () => undefined, forward: () => undefined },
  setNav: (nav) => set({ nav }),
}))
