import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { persistStorage } from '@/lib/storage'

interface PanelsState {
  /** Panels the person opened or folded, by id; the ones missing are as they start */
  open: Record<string, boolean>
  setOpen: (id: string, open: boolean) => void
}

export const usePanels = create<PanelsState>()(
  persist(
    (set) => ({
      open: {},
      setOpen: (id, open) => set((s) => ({ open: { ...s.open, [id]: open } })),
    }),
    { name: 'tracket-panels', storage: persistStorage, version: 1, partialize: (s) => ({ open: s.open }) },
  ),
)

/** Whether the sidebar panel `id` is open, and how to flip it. `startOpen` is how it is until the person chooses. */
export function usePanelOpen(id: string, startOpen: boolean) {
  const open = usePanels((s) => s.open[id]) ?? startOpen
  return { open, toggle: () => usePanels.getState().setOpen(id, !open) }
}
