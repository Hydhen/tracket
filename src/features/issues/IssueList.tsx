import { Columns2, Pin } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { formatDay, isOverdue, timeAgo } from '@/lib/dates'
import type { IssueSummary } from '@/lib/api'
import { StatusPill } from './StatusPill'
import { TimerDot } from '@/features/timer/RecordingDot'
import { useRowMoves } from '@/features/transitions/useRowMoves'
import { TicketKey } from './TicketKey'
import { AgentChip } from '@/features/sprocket/AgentsTab'
import { usePinToggle } from '@/features/pins/usePinToggle'
import { pinDrag, usePins } from '@/features/pins/pinStore'

const isReview = (i: IssueSummary) => i.status.category !== 'done' && /review|revue/i.test(i.status.name)

// Each issue lands in the first group that matches
const STATUS_GROUPS: { id: string; label: string; match: (i: IssueSummary) => boolean }[] = [
  { id: 'progress', label: 'In progress', match: (i) => i.status.category === 'indeterminate' && !isReview(i) },
  { id: 'review', label: 'In review', match: isReview },
  { id: 'todo', label: 'To do', match: (i) => i.status.category === 'new' && !isReview(i) },
  { id: 'done', label: 'Done', match: (i) => i.status.category === 'done' },
]

/** How a list cuts its tickets into groups: by status (the default), assignee or project, or not at all */
export type GroupBy = 'status' | 'assignee' | 'project' | 'none'

interface Group {
  id: string
  label: string
  items: IssueSummary[]
}

/** The groups in the order they show (the empty ones aren't drawn) */
function groupIssues(issues: IssueSummary[], by: GroupBy, noneLabel: string): Group[] {
  if (by === 'status') {
    return STATUS_GROUPS.map(({ id, label, match }) => ({ id, label, items: issues.filter(match) }))
  }
  if (by === 'none') return [{ id: 'all', label: noneLabel, items: issues }]
  const groups = new Map<string, Group>()
  for (const i of issues) {
    const [id, label] =
      by === 'project'
        ? [i.projectKey, i.projectKey]
        : [i.assignee?.accountId ?? '', i.assignee?.displayName ?? 'Unassigned']
    const group = groups.get(id) ?? { id, label, items: [] }
    group.items.push(i)
    groups.set(id, group)
  }
  // Alphabetical, the unassigned last
  return [...groups.values()].sort((a, b) => (a.id === '' ? 1 : b.id === '' ? -1 : a.label.localeCompare(b.label)))
}

export function Icon({ url }: { url: string | null | undefined }) {
  if (!url) return null
  return (
    <img
      src={url}
      alt=""
      className="size-4 shrink-0"
      onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
    />
  )
}

function IssueRow({
  issue: i,
  selected,
  inSide,
  inPinned,
  onSelect,
  onOpenSide,
}: {
  issue: IssueSummary
  selected: boolean
  inSide: boolean
  /** In the Pinned group: it can be dragged to another place there */
  inPinned: boolean
  onSelect: (key: string) => void
  onOpenSide: (key: string) => void
}) {
  const row = useRowMoves(i)
  const pin = usePinToggle(i.key)
  // Another pinned ticket is dragged over this one: it would go here
  const [dropHere, setDropHere] = useState(false)
  const pinDrop = inPinned
    ? {
        onDragStart: (e: React.DragEvent) => {
          pinDrag.key = i.key
          row.dragProps.onDragStart(e)
        },
        onDragEnd: () => {
          pinDrag.key = null
          row.dragProps.onDragEnd()
        },
        onDragOver: (e: React.DragEvent) => {
          if (!pinDrag.key || pinDrag.key === i.key) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          setDropHere(true)
        },
        onDragLeave: (e: React.DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropHere(false)
        },
        onDrop: (e: React.DragEvent) => {
          setDropHere(false)
          const key = pinDrag.key
          if (!key || key === i.key) return
          e.preventDefault()
          pinDrag.key = null
          usePins.getState().move(key, i.key)
          // The drag also opened the status overlay: a drop here ends it
          row.dragProps.onDragEnd()
        },
      }
    : {}

  return (
    <li
      className={cn(
        'group relative select-none',
        row.dragging && 'opacity-45',
        dropHere && 'shadow-[inset_0_2px_0_var(--pin)]',
      )}
      {...row.dragProps}
      {...pinDrop}
    >
      <button
        data-part="row"
        data-selected={selected || undefined}
        // Ctrl/Cmd+click picks several tickets to move together, Alt+click opens the side view
        onClick={(e) => row.handleModifierClick(e, () => onOpenSide(i.key)) || onSelect(i.key)}
        className={cn(
          'w-full border-b border-l-2 border-l-transparent px-4 py-2.5 text-left hover:bg-accent',
          selected && 'bg-accent',
          // Room for the pin, which stays in sight
          pin.pinned && 'pr-16',
          inSide && 'border-l-primary bg-accent/60',
          row.marked && 'bg-primary/10 ring-1 ring-inset ring-primary/40',
          row.flash && 'row-flash',
        )}
      >
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Icon url={i.issueType.iconUrl} />
          <TicketKey issueKey={i.key} nested className="font-medium" />
          <TimerDot issueKey={i.key} />
          <span className="ml-auto">{timeAgo(i.updated)}</span>
        </div>
        <div className="mt-0.5 truncate text-sm">{i.summary}</div>
        <div className="mt-1.5 flex items-center gap-2 text-xs">
          <StatusPill status={i.status} />
          {i.priority && (
            <span title={i.priority.name}>
              <Icon url={i.priority.iconUrl} />
            </span>
          )}
          <AgentChip issueKey={i.key} />
          {i.dueDate && (
            <span
              className={cn('ml-auto', isOverdue(i.dueDate) ? 'font-medium text-destructive' : 'text-muted-foreground')}
            >
              Due {formatDay(i.dueDate)}
            </span>
          )}
        </div>
      </button>
      <button
        onClick={pin.toggle}
        title={pin.pinned ? 'Unpin' : 'Pin to the top of the list'}
        aria-label={pin.label}
        aria-pressed={pin.pinned}
        className={cn(
          'absolute right-9 top-1.5 rounded border p-1 focus-visible:block group-hover:block',
          pin.pinned
            ? 'block border-transparent text-pin group-hover:border-border group-hover:bg-background'
            : 'hidden bg-background text-muted-foreground hover:text-foreground',
        )}
      >
        <Pin className={cn('size-3.5', pin.pinned && 'fill-current')} />
      </button>
      {!selected && !inSide && (
        <button
          onClick={() => onOpenSide(i.key)}
          title="Open in side view (Alt+click)"
          aria-label={`Open ${i.key} in side view`}
          className="absolute right-2 top-1.5 hidden rounded border bg-background p-1 text-muted-foreground hover:text-foreground focus-visible:block group-hover:block"
        >
          <Columns2 className="size-3.5" />
        </button>
      )}
    </li>
  )
}


export function IssueList({
  issues,
  pinned = [],
  groupBy = 'status',
  label = 'Tickets',
  selectedKey,
  sideKey,
  onSelect,
  onOpenSide,
}: {
  issues: IssueSummary[]
  /** Shown first, in this order, in a group of their own (and not again below) */
  pinned?: IssueSummary[]
  groupBy?: GroupBy
  /** The one group's title, when the list isn't grouped */
  label?: string
  selectedKey: string | undefined
  /** Issue currently open in the side view */
  sideKey: string | undefined
  onSelect: (key: string) => void
  onOpenSide: (key: string) => void
}) {
  const pinnedKeys = new Set(pinned.map((i) => i.key))
  const groups = groupIssues(
    issues.filter((i) => !pinnedKeys.has(i.key)),
    groupBy,
    label,
  )
  const row = (i: IssueSummary, inPinned: boolean) => (
    <IssueRow
      key={i.id}
      issue={i}
      selected={i.key === selectedKey}
      inSide={i.key === sideKey}
      inPinned={inPinned}
      onSelect={onSelect}
      onOpenSide={onOpenSide}
    />
  )
  return (
    <div data-part="list" className="flex-1 overflow-auto">
      {pinned.length > 0 && (
        <section data-part="pinned">
          <h2
            data-part="group-title"
            className="sticky top-0 z-10 flex items-center gap-1.5 border-b bg-background px-4 py-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground"
          >
            <Pin className="size-3 fill-current text-pin" aria-hidden="true" />
            Pinned · {pinned.length}
            {pinned.length > 1 && <span className="ml-auto normal-case tracking-normal">Drag to reorder</span>}
          </h2>
          <ul>{pinned.map((i) => row(i, true))}</ul>
        </section>
      )}
      {groups.map(({ id, label: title, items }) => {
        if (items.length === 0) return null
        return (
          <section key={id}>
            <h2 data-part="group-title" className="sticky top-0 z-10 border-b bg-background px-4 py-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {title} · {items.length}
            </h2>
            <ul>{items.map((i) => row(i, false))}</ul>
          </section>
        )
      })}
    </div>
  )
}
