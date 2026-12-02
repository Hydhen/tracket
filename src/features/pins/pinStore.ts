import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { persistStorage } from '@/lib/storage'

/** More would push the rest of the list out of sight */
export const MAX_PINS = 20

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/

interface PinsState {
  /** Pinned tickets, in the order the Pinned group shows them */
  keys: string[]
  /** Pins at the end, or unpins. Does nothing to pin once there are `MAX_PINS`. */
  toggle: (key: string) => void
  /** Puts the pins back as they were (Undo) */
  restore: (keys: string[]) => void
  /** Moves `key` to where `before` is, `before` and the rest going down one */
  move: (key: string, before: string) => void
}

export const usePins = create<PinsState>()(
  persist(
    (set) => ({
      keys: [],
      toggle: (key) =>
        set((s) =>
          s.keys.includes(key)
            ? { keys: s.keys.filter((k) => k !== key) }
            : s.keys.length >= MAX_PINS
              ? s
              : { keys: [...s.keys, key] },
        ),
      restore: (keys) => set({ keys }),
      move: (key, before) =>
        set((s) => {
          if (key === before || !s.keys.includes(key) || !s.keys.includes(before)) return s
          const rest = s.keys.filter((k) => k !== key)
          rest.splice(rest.indexOf(before), 0, key)
          return { keys: rest }
        }),
    }),
    {
      name: 'tracket-pins',
      storage: persistStorage,
      version: 1,
      partialize: (s) => ({ keys: s.keys }),
      // Keep well-formed, distinct keys only, in case the stored data was edited by hand
      merge: (persisted, current) => {
        const stored = (persisted as { keys?: unknown } | undefined)?.keys
        const keys = Array.isArray(stored)
          ? [...new Set(stored.filter((k): k is string => typeof k === 'string' && ISSUE_KEY.test(k)))].slice(0, MAX_PINS)
          : []
        return { ...current, keys }
      },
    },
  ),
)

/**
 * The pinned ticket being dragged to another place in the Pinned group. Outside React: the rows read it while the drag
 * goes on, and nothing needs to render again when it changes.
 */
export const pinDrag: { key: string | null } = { key: null }
