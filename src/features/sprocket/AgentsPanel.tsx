import { useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { IssueRow } from '@/features/issues/IssueList'
import { Panel } from '@/features/issues/Panel'
import type { IssueSummary } from '@/lib/api'
import { useAgentActions } from './agentActions'
import { defaultWorkflow, useDefaultsPrefs, useSprocketWorkflows } from './useSprocket'
import { cn } from '@/lib/utils'
import { ticketProject } from './worktree'

/**
 * The sidebar's Agents panel, above the timers: your tickets an agent works on, folded until you open it. While
 * tickets are dragged its title is also a drop target: each ticket gets its project's default workflow
 * (Settings › Sprocket); a ticket whose project has none is named in the toast.
 */
export function AgentsPanel({
  tickets,
  needsYou,
  selectedKey,
  sideKey,
  onSelect,
  onOpenSide,
  dragged,
  onDropped,
  style,
  className,
}: {
  /** The tickets an agent works on */
  tickets: IssueSummary[]
  needsYou: boolean
  selectedKey: string | undefined
  sideKey: string | undefined
  onSelect: (key: string) => void
  onOpenSide: (key: string) => void
  /** The tickets being dragged, if any */
  dragged: IssueSummary[] | null
  onDropped: () => void
  /** How tall it is, from whoever lays it out */
  style?: CSSProperties
  className?: string
}) {
  const [over, setOver] = useState(false)
  const workflows = useSprocketWorkflows(!!dragged)
  const prefs = useDefaultsPrefs()
  const queryClient = useQueryClient()
  const { start } = useAgentActions()

  // Each ticket gets its repository's default workflow, else its Jira project's
  const drop = async () => {
    const issues = dragged ?? []
    onDropped()
    const repos = await Promise.all(issues.map((issue) => ticketProject(queryClient, issue).catch(() => undefined)))
    const items = issues.flatMap((issue, i) => {
      const w = defaultWorkflow(workflows.data, prefs, issue.projectKey, repos[i]?.id)
      return w ? [{ issue, workflow: w.id, name: w.name }] : []
    })
    const skipped = issues
      .filter((i) => !items.some((it) => it.issue.key === i.key))
      .map((i) => `${i.key}: no default workflow for ${repos[issues.indexOf(i)]?.name ?? i.projectKey} (Settings › Sprocket)`)
    void start(items, undefined, skipped)
  }

  return (
    <Panel
      id="agents"
      title="Agents"
      count={tickets.length}
      startOpen={false}
      // The timers below have a line of their own
      borderWhenClosed={false}
      className={className}
      style={style}
      icon={
        needsYou ? (
          <span role="img" aria-label="An agent needs you" className="size-1.5 shrink-0 rounded-full" style={{ background: 'var(--sp-lit)' }} />
        ) : undefined
      }
      titleProps={{
        title: dragged ? "Drop tickets here to run each one's default workflow" : 'Your tickets an agent works on',
        onDragOver: (e) => {
          if (!dragged) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          setOver(true)
        },
        onDragLeave: () => setOver(false),
        onDrop: (e) => {
          e.preventDefault()
          setOver(false)
          void drop()
        },
        className: cn(
          'transition-[background,box-shadow] duration-200',
          dragged && !over && 'outline outline-dashed outline-(--zone-agents)',
        ),
        style: over
          ? {
              background: 'var(--zone-agents-tint)',
              color: 'var(--zone-agents)',
              boxShadow: '0 0 0 1px var(--zone-agents), 0 0 16px color-mix(in oklab, var(--zone-agents) 33%, transparent)',
            }
          : undefined,
      }}
    >
      {tickets.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          No agent works on your tickets. Drag tickets onto this title to start one.
        </p>
      ) : (
        <ul>
          {tickets.map((i) => (
            <IssueRow
              key={i.id}
              issue={i}
              selected={i.key === selectedKey}
              inSide={i.key === sideKey}
              inPinned={false}
              onSelect={onSelect}
              onOpenSide={onOpenSide}
            />
          ))}
        </ul>
      )}
    </Panel>
  )
}
