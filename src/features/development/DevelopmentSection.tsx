import { openUrl } from '@tauri-apps/plugin-opener'
import { ChevronRight, GitBranch, GitPullRequest } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import type { DevBranch, PullRequest } from '@/lib/api'
import { timeAgo } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useDevelopment, workState, type WorkState } from './useDevelopment'

const STATE_STYLE: Record<PullRequest['state'], string> = {
  open: 'bg-chip-active-bg text-chip-active-fg',
  draft: 'bg-muted text-muted-foreground',
  merged: 'bg-chip-done-bg text-chip-done-fg',
  declined: 'bg-destructive/10 text-destructive',
  unknown: 'bg-muted text-muted-foreground',
}

const STATE_LABEL: Record<PullRequest['state'], string> = {
  open: 'Open',
  draft: 'Draft',
  merged: 'Merged',
  declined: 'Declined',
  unknown: 'Unknown',
}

const WORK_LABEL: Record<WorkState, string> = {
  open: 'Pull request open',
  merged: 'Merged',
  declined: 'Declined',
  branch: 'Not merged · no pull request',
  none: 'No pull request',
}

const WORK_STYLE: Record<WorkState, string> = {
  open: STATE_STYLE.open,
  merged: STATE_STYLE.merged,
  declined: STATE_STYLE.declined,
  branch: STATE_STYLE.unknown,
  none: '',
}

function Pill({ className, children }: { className: string; children: string }) {
  return (
    <span data-part="chip" className={cn('shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium uppercase', className)}>
      {children}
    </span>
  )
}

/**
 * A row that opens its page in the tool when it has one, wherever it is clicked: the title is underlined while the
 * pointer is on it (`group-hover/row`).
 */
function RowLink({
  url,
  provider,
  className,
  children,
}: {
  url: string | null
  provider: string
  className?: string
  children: ReactNode
}) {
  if (!url) return <div className={className}>{children}</div>
  return (
    <button
      type="button"
      title={`Open in ${provider}`}
      onClick={() => openUrl(url)}
      className={cn('group/row cursor-pointer text-left', className)}
    >
      {children}
    </button>
  )
}

function PullRequestRow({ pr }: { pr: PullRequest }) {
  const route = [pr.sourceBranch, pr.destinationBranch].filter(Boolean).join(' → ')
  const details = [pr.repository, route, pr.author, pr.updated && timeAgo(pr.updated)].filter(Boolean)
  return (
    <li>
      <RowLink url={pr.url} provider={pr.provider} className="flex w-full items-center gap-2 px-3.5 py-2.5">
        <GitPullRequest className="size-3.5 shrink-0 text-muted-foreground" />
        <Pill className={STATE_STYLE[pr.state]}>{STATE_LABEL[pr.state]}</Pill>
        <span className="block min-w-0 flex-1">
          <span className="block truncate text-sm group-hover/row:underline">
            {pr.id && <span className="mr-1.5 text-muted-foreground">{pr.id}</span>}
            {pr.title}
          </span>
          {details.length > 0 && (
            <span className="block truncate text-xs text-muted-foreground">{details.join(' · ')}</span>
          )}
        </span>
      </RowLink>
    </li>
  )
}

function BranchRow({ branch }: { branch: DevBranch }) {
  return (
    <li className="flex items-center">
      <RowLink url={branch.url} provider={branch.provider} className="flex min-w-0 flex-1 items-center gap-2 px-3.5 py-2.5">
        <GitBranch className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="block min-w-0 flex-1">
          <span className="block truncate text-sm group-hover/row:underline">{branch.name}</span>
          {branch.repository && (
            <span className="block truncate text-xs text-muted-foreground">{branch.repository}</span>
          )}
        </span>
      </RowLink>
      {/* Another page than the row's: the row stops short of it */}
      {branch.createPullRequestUrl && (
        <Button variant="ghost" size="xs" className="mr-3.5 shrink-0" onClick={() => openUrl(branch.createPullRequestUrl!)}>
          Create pull request
        </Button>
      )}
    </li>
  )
}

/** One chip per state the pull requests are in, and the branches that have none yet: the section at a glance */
function Recap({ pullRequests, branches }: { pullRequests: PullRequest[]; branches: DevBranch[] }) {
  // Drafts count as open: both are still to do
  const shown = (pr: PullRequest): PullRequest['state'] => (pr.state === 'draft' ? 'open' : pr.state)
  const states = (['open', 'merged', 'declined', 'unknown'] as const)
    .map((state) => ({ state, count: pullRequests.filter((pr) => shown(pr) === state).length }))
    .filter(({ count }) => count > 0)
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {states.map(({ state, count }) => (
        <Pill key={state} className={STATE_STYLE[state]}>
          {`${count} ${STATE_LABEL[state]}`}
        </Pill>
      ))}
      {branches.length > 0 && (
        <Pill className={STATE_STYLE.unknown}>{`${branches.length} ${branches.length === 1 ? 'branch' : 'branches'}`}</Pill>
      )}
    </span>
  )
}

/**
 * The branches and pull requests of the ticket, from Jira's development panel, and whether they were merged.
 * Folded until opened, whatever it holds: its row says where things stand (the pull requests by state, or that there
 * are none), so the row looks the same before and after Jira has answered and nothing around it moves.
 */
export function DevelopmentSection({ issueKey, issueId }: { issueKey: string; issueId: string }) {
  const { data, error, isPending } = useDevelopment(issueKey, issueId)
  const [open, setOpen] = useState(false)

  const state = data ? workState(data) : 'none'
  // A branch that a pull request comes from is already told by it
  const fromPullRequests = new Set(data?.pullRequests.map((p) => p.sourceBranch))
  const branches = data?.branches.filter((b) => !fromPullRequests.has(b.name)) ?? []
  // Folded, or still loading: nothing shown under its row, which then has no room to leave below it
  const empty = !open || isPending

  // What the row says on its right, once Jira has answered
  const summary = error ? (
    <span title={error.message}>
      <Pill className={STATE_STYLE.unknown}>Unavailable</Pill>
    </span>
  ) : !data ? null : state === 'none' ? (
    <Pill className={STATE_STYLE.unknown}>No pull request</Pill>
  ) : open ? (
    <Pill className={WORK_STYLE[state]}>{WORK_LABEL[state]}</Pill>
  ) : (
    <Recap pullRequests={data.pullRequests} branches={branches} />
  )

  return (
    // Closer to the section before it when that one is folded too (the Agents section says so with `data-folded`)
    <section aria-busy={isPending} data-folded={empty || undefined} className="mt-8 [[data-folded]+&]:mt-4">
      {/* The whole row opens and closes it. Its height is the pill's, so the pill coming in doesn't push anything */}
      <button
        type="button"
        data-foldable
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn('group/fold flex min-h-6 w-full cursor-pointer items-center gap-1 rounded text-left', !empty && 'mb-2')}
      >
        <ChevronRight
          className={cn('-ml-1 size-4 text-muted-foreground transition-[transform,color] group-hover/fold:text-foreground', open && 'rotate-90')}
        />
        <h2
          data-part="section-label"
          className={cn(
            'text-xs font-medium uppercase tracking-wide text-muted-foreground transition-colors',
            isPending && 'label-loading',
          )}
        >
          Development
        </h2>
        <span className="ml-auto flex min-w-0 items-center">{summary}</span>
      </button>

      {open &&
        data &&
        (state === 'none' ? (
          <div className="rounded-[10px] border border-dashed px-3.5 py-3 text-[13px] text-muted-foreground">
            No branch or pull request yet.
          </div>
        ) : (
          <ul className="divide-y overflow-hidden rounded-[10px] border bg-card">
            {data.pullRequests.map((pr) => (
              <PullRequestRow key={`${pr.provider}${pr.id}${pr.url}`} pr={pr} />
            ))}
            {branches.map((b) => (
              <BranchRow key={`${b.provider}${b.repository}${b.name}`} branch={b} />
            ))}
          </ul>
        ))}
      {open && error && <p className="text-sm text-muted-foreground">Couldn't read the development panel of this ticket: {error.message}</p>}
    </section>
  )
}
