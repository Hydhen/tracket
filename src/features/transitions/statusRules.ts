import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { IssueSummary, Person } from '@/lib/api'
import { persistStorage } from '@/lib/storage'

const MAX_STATUSES = 8

interface StatusRulesState {
  /** Moving a ticket to one of `statuses` assigns it to you */
  assignOnMove: boolean
  /** Status names, compared without case */
  statuses: string[]
  /** Also when someone else has it (the toast says who, and Undo gives it back) */
  takeFromOthers: boolean
  set: (rules: Partial<Pick<StatusRulesState, 'assignOnMove' | 'takeFromOthers'>>) => void
  addStatus: (name: string) => void
  removeStatus: (name: string) => void
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const useStatusRules = create<StatusRulesState>()(
  persist(
    (set) => ({
      assignOnMove: true,
      statuses: ['In Progress'],
      takeFromOthers: true,
      set: (rules) => set(rules),
      addStatus: (name) =>
        set((s) =>
          !name.trim() || s.statuses.length >= MAX_STATUSES || s.statuses.some((x) => same(x, name))
            ? s
            : { statuses: [...s.statuses, name.trim()] },
        ),
      removeStatus: (name) => set((s) => ({ statuses: s.statuses.filter((x) => !same(x, name)) })),
    }),
    {
      name: 'tracket-status-rules',
      storage: persistStorage,
      version: 1,
      partialize: ({ assignOnMove, statuses, takeFromOthers }) => ({ assignOnMove, statuses, takeFromOthers }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Record<'assignOnMove' | 'takeFromOthers' | 'statuses', unknown>>
        return {
          ...current,
          assignOnMove: typeof p.assignOnMove === 'boolean' ? p.assignOnMove : current.assignOnMove,
          takeFromOthers: typeof p.takeFromOthers === 'boolean' ? p.takeFromOthers : current.takeFromOthers,
          statuses: Array.isArray(p.statuses)
            ? p.statuses.filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, MAX_STATUSES)
            : current.statuses,
        }
      },
    },
  ),
)

/**
 * What moving the ticket to `target` does to its assignee under the rules: nothing (null), assign it to you, or take it
 * from whoever has it.
 */
export function assignOnMove(
  issue: IssueSummary,
  target: IssueSummary['status'],
  me: Person,
  rules: Pick<StatusRulesState, 'assignOnMove' | 'statuses' | 'takeFromOthers'> = useStatusRules.getState(),
): { from: Person | null } | null {
  if (!rules.assignOnMove || !rules.statuses.some((s) => same(s, target.name))) return null
  if (issue.assignee?.accountId === me.accountId) return null
  if (issue.assignee && !rules.takeFromOthers) return null
  return { from: issue.assignee ?? null }
}
