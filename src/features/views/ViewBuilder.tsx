import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Spinner } from '@/components/Spinner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { StatusPill } from '@/features/issues/StatusPill'
import type { GroupBy } from '@/features/issues/IssueList'
import { api, type ApiError, type IssueList, type IssueSummary } from '@/lib/api'
import { useDebounced } from '@/lib/useDebounced'
import { cn } from '@/lib/utils'
import {
  filtersJql,
  NO_FILTERS,
  viewQueryJql,
  type AssigneeFilter,
  type DueFilter,
  type SavedView,
  type ViewFilters,
} from './viewStore'

const PREVIEW_LIMIT = 50

const GROUP_BY: [GroupBy, string][] = [
  ['status', 'Status'],
  ['assignee', 'Assignee'],
  ['project', 'Project'],
  ['none', 'None'],
]
const ASSIGNEES: [AssigneeFilter, string][] = [
  ['me', 'Me'],
  ['none', 'Unassigned'],
  ['others', 'Someone else'],
]
const DUES: [DueFilter, string][] = [
  ['overdue', 'Overdue'],
  ['week', 'Due this week'],
  ['any', 'Has a due date'],
]

const chip = (on: boolean) =>
  cn(
    'h-7 rounded-full border px-2.5 text-xs font-medium',
    on ? 'border-foreground bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
  )
const segment = (on: boolean) =>
  cn('rounded px-2.5 py-1 text-xs font-medium', on ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground')

const toggled = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value])

/** A row of chips for the common values, and a menu for the others */
function ChipRow<T extends string>({
  label,
  options,
  more,
  picked,
  onToggle,
}: {
  label: string
  options: [T, string][]
  /** Values not among the chips, offered in a menu */
  more?: string[]
  picked: T[]
  onToggle: (value: T) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{label}</span>
      {options.map(([value, text]) => (
        <button key={value} type="button" aria-pressed={picked.includes(value)} onClick={() => onToggle(value)} className={chip(picked.includes(value))}>
          {text}
        </button>
      ))}
      {more && more.length > 0 && (
        <select
          aria-label={`More ${label.toLowerCase()} values`}
          className="h-7 rounded-full border border-dashed bg-transparent px-2 text-xs text-muted-foreground"
          value=""
          onChange={(e) => e.target.value && onToggle(e.target.value as T)}
        >
          <option value="">More…</option>
          {more.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

/**
 * Making or changing a view of the sidebar: chips that write the JQL (or the JQL itself), how to group the list, and a
 * preview of what Jira finds.
 */
export function ViewBuilder({
  initial,
  myIssues,
  onSave,
  onDelete,
  onClose,
}: {
  /** The view to change; a new view when it has no name yet */
  initial: SavedView
  /** The user's open tickets: their projects and statuses are offered first */
  myIssues: IssueSummary[]
  onSave: (view: SavedView) => void
  onDelete?: () => void
  onClose: () => void
}) {
  const [name, setName] = useState(initial.name)
  const [mode, setMode] = useState(initial.mode)
  const [filters, setFilters] = useState<ViewFilters>(initial.filters)
  const [jql, setJql] = useState(initial.mode === 'jql' ? initial.jql : filtersJql(initial.filters))
  const [groupBy, setGroupBy] = useState<GroupBy>(initial.groupBy)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const projects = useQuery({ queryKey: ['projects'], queryFn: api.listProjects, staleTime: 10 * 60_000 })
  const statuses = useQuery({ queryKey: ['statuses'], queryFn: api.listStatuses, staleTime: 10 * 60_000 })
  const savedFilters = useQuery({ queryKey: ['jira-filters'], queryFn: api.listFilters, enabled: importing, staleTime: 60_000 })

  // The projects and statuses of your tickets first, with those already picked
  const commonProjects = [...new Set([...myIssues.map((i) => i.projectKey), ...filters.project])].sort()
  const commonStatuses = [...new Set([...myIssues.map((i) => i.status.name), ...filters.status])]
  const moreProjects = (projects.data ?? []).map((p) => p.key).filter((k) => !commonProjects.includes(k))
  const moreStatuses = (statuses.data ?? []).map((s) => s.name).filter((n) => !commonStatuses.includes(n))

  const setFilter = <K extends keyof ViewFilters>(key: K, value: ViewFilters[K][number]) =>
    setFilters((f) => ({ ...f, [key]: toggled(f[key] as string[], value) }))

  const query = viewQueryJql({ mode, filters, jql })
  const previewJql = useDebounced(query, 400)
  const preview = useQuery<IssueList, ApiError>({
    queryKey: ['search', previewJql, PREVIEW_LIMIT],
    queryFn: () => api.searchIssues(previewJql, PREVIEW_LIMIT),
    enabled: previewJql !== '',
    retry: false,
    staleTime: 30_000,
  })
  const settled = previewJql === query

  const starters: [string, Partial<ViewFilters>][] = [
    ['Due this week', { assignee: ['me'], due: ['week'] }],
    ['Overdue', { assignee: ['me'], due: ['overdue'] }],
    ['Unassigned in my projects', { assignee: ['none'], project: [...new Set(myIssues.map((i) => i.projectKey))] }],
    ["Others' in my projects", { assignee: ['others'], project: [...new Set(myIssues.map((i) => i.projectKey))] }],
  ]

  const canSave = name.trim() !== '' && query !== '' && !(settled && preview.isError)
  const save = () =>
    canSave &&
    onSave({
      id: initial.id,
      name: name.trim(),
      mode,
      filters,
      jql: mode === 'jql' ? jql.trim() : '',
      groupBy,
    })

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 px-4 pb-4 pt-[8vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="view-builder-title"
        data-part="view-builder"
        className="flex w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-background text-foreground shadow-xl"
      >
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <h2 id="view-builder-title" className="text-sm font-semibold">
            {initial.name ? 'Edit view' : 'New view'}
          </h2>
          <Button variant="ghost" size="icon" className="ml-auto size-7" aria-label="Close" onClick={onClose}>
            <X className="size-3.5" />
          </Button>
        </div>

        <div className="flex flex-wrap">
          <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-4 p-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="view-name" className="text-[13px] font-medium">
                Name
              </label>
              <Input id="view-name" value={name} autoFocus onChange={(e) => setName(e.target.value)} maxLength={40} />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[13px] font-medium">Filters</span>
              <div role="tablist" aria-label="Filter with" className="ml-auto flex rounded-md bg-muted p-0.5">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'chips'}
                  className={segment(mode === 'chips')}
                  onClick={() => setMode('chips')}
                >
                  Chips
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'jql'}
                  className={segment(mode === 'jql')}
                  onClick={() => {
                    // Starts from what the chips say
                    if (mode === 'chips') setJql(filtersJql(filters))
                    setMode('jql')
                  }}
                >
                  JQL
                </button>
              </div>
            </div>

            {mode === 'chips' && (
              <div className="flex flex-col gap-2.5">
                <ChipRow
                  label="Project"
                  options={commonProjects.map((p) => [p, p])}
                  more={moreProjects}
                  picked={filters.project}
                  onToggle={(v) => setFilter('project', v)}
                />
                <ChipRow
                  label="Status"
                  options={commonStatuses.map((s) => [s, s])}
                  more={moreStatuses}
                  picked={filters.status}
                  onToggle={(v) => setFilter('status', v)}
                />
                <ChipRow label="Assignee" options={ASSIGNEES} picked={filters.assignee} onToggle={(v) => setFilter('assignee', v)} />
                <ChipRow label="Due" options={DUES} picked={filters.due} onToggle={(v) => setFilter('due', v)} />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="view-jql" className="text-xs text-muted-foreground">
                {mode === 'chips' ? 'JQL (made from the chips)' : 'JQL'}
              </label>
              <textarea
                id="view-jql"
                rows={3}
                value={mode === 'chips' ? filtersJql(filters) : jql}
                readOnly={mode === 'chips'}
                onChange={(e) => setJql(e.target.value)}
                className={cn(
                  'resize-y rounded-md border px-2.5 py-2 font-mono text-xs leading-relaxed',
                  mode === 'chips' ? 'bg-muted text-muted-foreground' : 'bg-transparent',
                )}
              />
              {mode === 'jql' && (
                <p className="text-xs text-muted-foreground">Back to Chips, the chips' JQL replaces yours.</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">Group by</span>
              <div role="radiogroup" aria-label="Group by" className="flex w-fit rounded-md bg-muted p-0.5">
                {GROUP_BY.map(([value, text]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={groupBy === value}
                    className={segment(groupBy === value)}
                    onClick={() => setGroupBy(value)}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Start from</span>
              {starters.map(([label, f]) => (
                <button
                  key={label}
                  type="button"
                  className="h-7 rounded-full border px-2.5 text-xs hover:bg-accent"
                  onClick={() => {
                    setFilters({ ...NO_FILTERS, ...f })
                    setMode('chips')
                    if (!name.trim()) setName(label)
                  }}
                >
                  {label}
                </button>
              ))}
              {!importing ? (
                <button
                  type="button"
                  className="h-7 rounded-full border border-dashed px-2.5 text-xs text-muted-foreground hover:bg-accent"
                  onClick={() => setImporting(true)}
                >
                  Import a Jira filter…
                </button>
              ) : savedFilters.isPending ? (
                <Spinner />
              ) : savedFilters.isError ? (
                <span className="text-xs text-destructive">{savedFilters.error.message}</span>
              ) : savedFilters.data.length === 0 ? (
                <span className="text-xs text-muted-foreground">No starred filter in Jira.</span>
              ) : (
                <select
                  aria-label="Jira filter"
                  autoFocus
                  className="h-7 rounded-full border bg-transparent px-2 text-xs"
                  value=""
                  onChange={(e) => {
                    const picked = savedFilters.data.find((f) => f.name === e.target.value)
                    if (!picked) return
                    setJql(picked.jql)
                    setMode('jql')
                    if (!name.trim()) setName(picked.name.slice(0, 40))
                    setImporting(false)
                  }}
                >
                  <option value="">Your starred filters…</option>
                  {savedFilters.data.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-[1_1_320px] flex-col border-l bg-muted">
            <div className="flex items-center border-b px-3.5 py-2.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Preview</span>
              <span className="ml-auto">
                {preview.isFetching || !settled ? (
                  <Spinner />
                ) : preview.data ? (
                  `${preview.data.issues.length}${preview.data.hasMore ? '+' : ''} ticket${preview.data.issues.length === 1 ? '' : 's'}`
                ) : null}
              </span>
            </div>
            <ul data-part="view-preview" className="max-h-[420px] overflow-auto">
              {settled && preview.isError && (
                <li className="px-3.5 py-5 text-sm text-destructive">{preview.error.message}</li>
              )}
              {preview.data?.issues.map((i) => (
                <li key={i.id} className="border-b bg-background px-3.5 py-2">
                  <div className="flex gap-2 text-xs text-muted-foreground">
                    <span className="font-medium">{i.key}</span>
                    <span className="ml-auto truncate">{i.assignee?.displayName ?? 'Unassigned'}</span>
                  </div>
                  <div className="truncate text-[13px]">{i.summary}</div>
                  <StatusPill status={i.status} />
                </li>
              ))}
              {preview.data && preview.data.issues.length === 0 && !preview.isError && (
                <li className="px-3.5 py-5 text-center text-sm text-muted-foreground">No tickets match yet.</li>
              )}
            </ul>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t px-4 py-3">
          {onDelete && (
            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={onDelete}>
              Delete view
            </Button>
          )}
          <Button variant="outline" size="sm" className="ml-auto" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" disabled={!canSave} onClick={save}>
            Save view
          </Button>
        </div>
      </div>
    </div>
  )
}
