import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GroupBy } from '@/features/issues/IssueList'
import { persistStorage } from '@/lib/storage'

export const MAX_VIEWS = 12

export type AssigneeFilter = 'me' | 'none' | 'others'
export type DueFilter = 'overdue' | 'week' | 'any'

/** What the chips pick; an empty list doesn't filter on it */
export interface ViewFilters {
  project: string[]
  /** Status names */
  status: string[]
  assignee: AssigneeFilter[]
  due: DueFilter[]
}

export interface SavedView {
  id: string
  name: string
  /** `chips`: the JQL is made from `filters`; `jql`: `jql` is the user's own */
  mode: 'chips' | 'jql'
  filters: ViewFilters
  jql: string
  groupBy: GroupBy
}

export const NO_FILTERS: ViewFilters = { project: [], status: [], assignee: [], due: [] }

const quote = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/** The JQL the chips stand for. Without a status picked, only tickets not done. */
export function filtersJql(f: ViewFilters): string {
  const parts: string[] = []
  if (f.project.length) parts.push(`project in (${f.project.map(quote).join(', ')})`)
  parts.push(f.status.length ? `status in (${f.status.map(quote).join(', ')})` : 'statusCategory != Done')
  if (f.assignee.length) {
    const who = f.assignee.map((a) =>
      a === 'me' ? 'assignee = currentUser()' : a === 'none' ? 'assignee is EMPTY' : '(assignee != currentUser() AND assignee is not EMPTY)',
    )
    parts.push(who.length > 1 ? `(${who.join(' OR ')})` : who[0])
  }
  if (f.due.length) {
    const when = f.due.map((d) => (d === 'overdue' ? 'duedate < startOfDay()' : d === 'week' ? 'duedate <= endOfWeek()' : 'duedate is not EMPTY'))
    parts.push(when.length > 1 ? `(${when.join(' OR ')})` : when[0])
  }
  return `${parts.join(' AND ')} ORDER BY updated DESC`
}

/** What the view asks Jira */
export const viewQueryJql = (v: Pick<SavedView, 'mode' | 'filters' | 'jql'>) =>
  v.mode === 'jql' ? v.jql.trim() : filtersJql(v.filters)

interface ViewsState {
  views: SavedView[]
  /** Whether the sidebar has its row of views: off until it is turned on in Settings > Appearance */
  shown: boolean
  setShown: (shown: boolean) => void
  /** Adds the view, or replaces the one with its id */
  save: (view: SavedView) => void
  remove: (id: string) => void
}

const GROUPS: GroupBy[] = ['status', 'assignee', 'project', 'none']
const strings = (v: unknown, ok: (s: string) => boolean = () => true) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ok(x)) : []

/** Keeps the well-formed views only, in case the stored data was edited by hand */
function sanitize(raw: unknown): SavedView[] {
  if (!Array.isArray(raw)) return []
  const views: SavedView[] = []
  for (const item of raw as Partial<Record<keyof SavedView, unknown>>[]) {
    if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' || !item.name.trim()) continue
    const f = (item.filters ?? {}) as Partial<Record<keyof ViewFilters, unknown>>
    views.push({
      id: item.id,
      name: item.name.trim(),
      mode: item.mode === 'jql' ? 'jql' : 'chips',
      jql: typeof item.jql === 'string' ? item.jql : '',
      groupBy: GROUPS.includes(item.groupBy as GroupBy) ? (item.groupBy as GroupBy) : 'status',
      filters: {
        project: strings(f.project, (s) => /^[A-Z][A-Z0-9_]*$/.test(s)),
        status: strings(f.status, (s) => s.trim() !== ''),
        assignee: strings(f.assignee, (s) => ['me', 'none', 'others'].includes(s)) as AssigneeFilter[],
        due: strings(f.due, (s) => ['overdue', 'week', 'any'].includes(s)) as DueFilter[],
      },
    })
    if (views.length >= MAX_VIEWS) break
  }
  return views
}

export const useViews = create<ViewsState>()(
  persist(
    (set) => ({
      views: [],
      shown: false,
      setShown: (shown) => set({ shown }),
      save: (view) =>
        set((s) =>
          s.views.some((v) => v.id === view.id)
            ? { views: s.views.map((v) => (v.id === view.id ? view : v)) }
            : s.views.length >= MAX_VIEWS
              ? s
              : { views: [...s.views, view] },
        ),
      remove: (id) => set((s) => ({ views: s.views.filter((v) => v.id !== id) })),
    }),
    {
      name: 'tracket-views',
      storage: persistStorage,
      version: 1,
      partialize: (s) => ({ views: s.views, shown: s.shown }),
      merge: (persisted, current) => {
        const stored = persisted as { views?: unknown; shown?: unknown } | undefined
        return { ...current, views: sanitize(stored?.views), shown: stored?.shown === true }
      },
    },
  ),
)

/** The sidebar's tab for a view */
export const viewTab = (id: string) => `view:${id}` as const
