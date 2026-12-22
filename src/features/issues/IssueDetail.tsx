import { openUrl } from '@tauri-apps/plugin-opener'
import { keepPreviousData, useIsFetching, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  ListTree,
  MessageSquarePlus,
  Paperclip,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSession } from '@/features/auth/useSession'
import { useMediaViewer } from '@/features/media/useMediaViewer'
import { BOARD_ISSUES } from '@/features/board/useBoard'
import { JiraHtml } from '@/components/JiraHtml'
import { Spinner } from '@/components/Spinner'
import { Button } from '@/components/ui/button'
import { MenuButton } from '@/components/ui/menu-button'
import {
  fieldLabel,
  isJiraField,
  jiraKeyOf,
  useTicketFields,
  type BuiltinFieldId,
} from '@/features/settings/ticketFields'
import { useChildren } from '@/features/tree/useTree'
import { workPrompt } from '@/features/workspace/prompt'
import { LauncherOutline } from '@/features/workspace/LauncherOutline'
import { WorktreeConflictDialog } from '@/features/workspace/WorktreeConflictDialog'
import { launcherName, useLauncher, type LauncherId } from '@/features/workspace/launcher'
import { useProjects } from '@/features/workspace/repos'
import { fieldsUsed, PROJECT_FIELD, resolveProject, type FieldValues } from '@/features/workspace/routing'
import { ProjectMenu } from '@/features/workspace/ProjectMenu'
import {
  api,
  ApiError,
  type IssueSummary,
  type Person,
  type Worktree,
  type WorktreeConflict,
  type WorktreeStrategy,
} from '@/lib/api'
import { copyText, useCopyPopup } from '@/lib/clipboard'
import { mediaUrl } from '@/lib/html'
import { formatDay, isOverdue, timeAgo } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { CommentEditor } from './CommentEditor'
import { DeleteCommentDialog } from './DeleteCommentDialog'
import { usePaneShortcut } from './usePaneShortcut'
import { DescriptionEditor } from './DescriptionEditor'
import { Icon } from './IssueList'
import { isWideValue } from './fieldValue'
import { JiraFieldValue } from './JiraFieldValue'
import { TimeTracker } from '@/features/timer/TimeTracker'
import { AgentsMenu } from '@/features/sprocket/AgentsMenu'
import { AgentsSection } from '@/features/sprocket/AgentsSection'
import { PinButton } from '@/features/pins/PinButton'
import { DevelopmentSection } from '@/features/development/DevelopmentSection'
import { pendingStart } from '@/features/create/pendingStart'
import { isFromSprocket, useSprocketPrefs, useSprocketReady } from '@/features/sprocket/useSprocket'
import { ticketWorktree } from '@/features/sprocket/worktree'
import { AssigneeMenu } from '@/features/assign/AssigneeMenu'
import { StatusMenu } from '@/features/transitions/StatusMenu'
import { useTicketMoves } from '@/features/transitions/movesContext'
import { StatusPill } from './StatusPill'
import { TicketKey } from './TicketKey'
import { TicketActionsContext } from './ticketActions'
import { useIssueDetail } from './useIssueDetail'

/** What is kept of one ticket: reloaded by the refresh button */
const TICKET_QUERIES = ['issue', 'development', 'field-values', 'routing-values', 'transitions', 'edit-meta', 'children']
/** The lists the ticket's own fields (status, priority, summary…) are read from */
const LIST_QUERIES = ['issues', 'search', 'tree-roots', 'children', BOARD_ISSUES]

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div data-part="cell" className={cn('min-w-0', wide && 'col-span-full')}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  )
}

function PersonLabel({ person }: { person: Person | null | undefined }) {
  if (!person) return <span className="text-muted-foreground">Unassigned</span>
  return (
    <span className="inline-flex items-center gap-1.5">
      {person.avatarUrl && <img src={person.avatarUrl} alt="" className="size-5 rounded-full" />}
      <span className="truncate">{person.displayName}</span>
    </span>
  )
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** The attachments that can be looked at in the viewer */
function mediaKind(mimeType: string): 'image' | 'video' | null {
  if (mimeType.startsWith('video/')) return 'video'
  // An SVG can carry scripts of its own: it stays a file
  if (mimeType.startsWith('image/') && !mimeType.startsWith('image/svg')) return 'image'
  return null
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 data-part="section-label" className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
      {children}
    </h2>
  )
}

export function IssueDetail({
  issue,
  site,
  onOpenIssue,
  onOpenAsTree,
  isTreeRoot,
}: {
  issue: IssueSummary
  site: string
  /** Opens a child ticket, in the side view when `side` is true */
  onOpenIssue: (issue: IssueSummary, side: boolean) => void
  /** Shows this ticket and its children in the Tree view */
  onOpenAsTree: (issue: IssueSummary) => void
  /** Already a root of the tree, so the button only needs to bring the tree up */
  isTreeRoot: boolean
}) {
  const { data: detail, error, isPending } = useIssueDetail(issue.key, issue.updated)
  const children = useChildren(issue.key, issue.canHaveChildren)
  const childIssues = children.data?.issues ?? []
  // Collapsed by default: long threads would push everything else off screen
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [editingDescription, setEditingDescription] = useState(false)
  const [commenting, setCommenting] = useState(false)
  const [editingComment, setEditingComment] = useState<string | null>(null)
  const [deletingComment, setDeletingComment] = useState<string | null>(null)
  // Only one's own comments are offered for editing and deleting
  const myAccountId = useSession().data?.accountId

  // Worktree + the chosen app (VS Code or herdr), in the folder of the project the ticket belongs to
  // The project the ticket belongs to says where to work: the metadata that identify projects are
  // read off the ticket ahead of the click, so the button can say where it goes
  const projects = useProjects((s) => s.projects)
  // The project picked by hand on this ticket, which wins over the metadata (and needs none read)
  const chosenId = useProjects((s) => s.chosen[issue.key])
  const chosen = chosenId ? projects.find((p) => p.id === chosenId) : undefined
  const routingFields = chosen ? [] : fieldsUsed(projects)
  const queryClient = useQueryClient()
  const routingValues = (fields: string[]) => ({
    queryKey: ['routing-values', issue.key, issue.updated, fields.join(',')],
    queryFn: () => api.getFieldValues(issue.key, fields),
    staleTime: 60_000,
  })
  // The Jira project is already known, the rest comes from Jira
  const projectOf = (fetched: FieldValues) =>
    resolveProject(projects, chosenId, { ...fetched, [PROJECT_FIELD]: [issue.projectKey] })
  // The picker next to Start working: opened by it when no project fits but some can be picked by hand
  const [pickingProject, setPickingProject] = useState(false)
  const routing = useQuery({ ...routingValues(routingFields), enabled: routingFields.length > 0 })
  const target = routingFields.length === 0 || routing.data ? projectOf(routing.data ?? {}) : undefined

  const { linkRepo } = useContext(TicketActionsContext)
  const moves = useTicketMoves()

  const isOfTicket = (key: readonly unknown[]) => TICKET_QUERIES.includes(key[0] as string) && key[1] === issue.key
  const refreshing = useIsFetching({ predicate: (q) => isOfTicket(q.queryKey) }) > 0
  // Asks Jira again for everything shown about the ticket, and for the lists that hold its summary fields
  const refresh = () => {
    void queryClient.invalidateQueries({ predicate: (q) => isOfTicket(q.queryKey) })
    void queryClient.invalidateQueries({ predicate: (q) => LIST_QUERIES.includes(q.queryKey[0] as string) })
  }
  const app = useLauncher((s) => s.app)
  const appName = launcherName(app)
  // What stands in the way of the ticket's worktree, until the user has said what to do about it
  const [worktreeConflict, setWorktreeConflict] = useState<WorktreeConflict | null>(null)
  const startWork = useMutation<
    | { kind: 'started'; worktree: Worktree; app: LauncherId; promptSent: boolean; alreadyOpen: boolean }
    | { kind: 'conflict'; conflict: WorktreeConflict },
    ApiError,
    WorktreeStrategy | undefined
  >({
    onSuccess: (result) => setWorktreeConflict(result.kind === 'conflict' ? result.conflict : null),
    mutationFn: async (strategy) => {
      const values = routingFields.length > 0 ? await queryClient.fetchQuery(routingValues(routingFields)) : {}
      const project = projectOf(values)
      if (!project) {
        throw new ApiError('unexpected', 'No project in the settings has the metadata of this ticket. Add one, or change its metadata.')
      }
      const outcome = await api.createWorktree(project.path, issue.key, strategy)
      if (outcome.status === 'conflict') return { kind: 'conflict', conflict: outcome.conflict }
      const worktree = outcome.worktree
      if (app === 'herdr') {
        // Claude Code is started there with the prompt, so there is nothing to paste
        const launch = await api.openInHerdr(worktree.folder, issue.key, workPrompt(issue, site, project))
        return { kind: 'started', worktree, app, promptSent: launch.promptSent, alreadyOpen: launch.alreadyOpen }
      }
      await api.openInVscode(worktree.folder)
      return { kind: 'started', worktree, app, promptSent: false, alreadyOpen: false }
    },
  })
  const started = startWork.data?.kind === 'started' ? startWork.data : undefined

  // Sprocket's agents work in the ticket's worktree, made here as Start working makes it
  const sprocketReady = useSprocketReady()
  const sprocketPrefs = useSprocketPrefs()
  const worktreeFolder = () => ticketWorktree(queryClient, issue)
  const copyPopup = useCopyPopup()

  // Ctrl+M: the thread opens on a new comment, which takes the focus and is scrolled to (also when it was already open)
  const paneRef = useRef<HTMLDivElement>(null)
  const newCommentRef = useRef<HTMLDivElement>(null)
  const [commentRequests, setCommentRequests] = useState(0)
  usePaneShortcut(paneRef, 'r', refresh)
  usePaneShortcut(paneRef, 'm', () => {
    setCommentsOpen(true)
    setCommenting(true)
    setCommentRequests((n) => n + 1)
  })
  useEffect(() => {
    if (commentRequests === 0) return
    // After the render that shows the editor
    const frame = requestAnimationFrame(() => {
      const field = newCommentRef.current?.querySelector('textarea')
      field?.focus({ preventScroll: true })
      newCommentRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [commentRequests])

  // The big title scrolled under the top row: the row shows the title itself from then on
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [titleScrolled, setTitleScrolled] = useState(false)
  useEffect(() => {
    const title = titleRef.current
    if (!title) return
    // What scrolls is the pane around the ticket; the top row covers its first 45px
    const observer = new IntersectionObserver(([entry]) => setTitleScrolled(!entry.isIntersecting), {
      root: title.closest('main, aside'),
      rootMargin: '-45px 0px 0px 0px',
    })
    observer.observe(title)
    return () => observer.disconnect()
  }, [])

  // The big title goes up into the top row as the ticket scrolls: the row's copy of it starts on the big one
  // (same place, same size, same line breaks) and flies to its slot, small, cut down to its first line. It is an
  // animation that the scroll starts, not one that follows the scroll.
  const slotRef = useRef<HTMLDivElement>(null)
  const flyRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const title = titleRef.current
    const slot = slotRef.current
    const fly = flyRef.current
    const pane = title?.closest('main, aside')
    if (!title || !slot || !fly || !pane) return

    const BIG_OVER_SMALL = 20 / 14 // text-xl over text-sm
    const ROW = 45 // The height of the top row
    const SMALL_LINE = 20 // One line of text-sm
    const reset = () => {
      title.style.opacity = ''
      slot.style.overflow = ''
      fly.dataset.fly = 'false'
      for (const prop of ['transform', 'transform-origin', 'translate', 'opacity', 'width', 'height', 'display']) {
        fly.style.removeProperty(prop)
      }
    }

    // The whole way, from the big title to the row or back, takes this long
    const FULL_TRIP_MS = 150
    let frame = 0
    let shown = -1 // How far the copy is on its way, 0 to 1; -1 until it is first placed
    let last = 0
    const update = (now: number) => {
      frame = 0
      const big = title.getBoundingClientRect()
      const small = slot.getBoundingClientRect()
      const rowBottom = pane.getBoundingClientRect().top + ROW
      // Where the copy should be, one or the other: in the ticket, on the big title (0), or in the row (1). The
      // scroll only picks which, from the moment the big title is about to go under the row; the copy then gets
      // there in its own time, so it is never left half way
      const wanted = big.top < rowBottom + 16 ? 1 : 0
      // A frame comes long after the last one when the scroll had stopped: count that as a short one
      const step = shown < 0 ? 1 : Math.min(now - last, 50) / FULL_TRIP_MS
      shown = shown < 0 ? wanted : shown + Math.min(step, Math.max(-step, wanted - shown))
      last = now
      if (shown !== wanted) schedule()

      const progress = shown
      const scale = 1 + (1 - progress) * (BIG_OVER_SMALL - 1)

      fly.dataset.fly = 'true'
      fly.style.translate = 'none'
      fly.style.transformOrigin = '0 0'
      // Never higher than its slot: the big title has left the row by the time the copy is still on its way
      fly.style.transform = `translate(${(1 - progress) * (big.left - small.left)}px, ${(1 - progress) * Math.max(0, big.top - small.top)}px) scale(${scale})`
      // Once scaled, as wide and as high as the big title: it breaks its lines in the same places. In its slot it
      // is left to its classes: one line, ending with an ellipsis
      const arrived = progress >= 1
      fly.style.width = arrived ? '' : `${small.width + (1 - progress) * (big.width / BIG_OVER_SMALL - small.width)}px`
      fly.style.height = arrived
        ? ''
        : `${SMALL_LINE + (1 - progress) * (big.height / BIG_OVER_SMALL - SMALL_LINE)}px`
      fly.style.display = arrived ? '' : 'block'
      fly.style.opacity = progress > 0 ? '1' : '0'
      // The big one stays under the copy while it is on the move
      title.style.opacity = progress > 0 ? '0' : ''
      slot.style.overflow = progress < 1 ? 'visible' : ''
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    update(performance.now())
    pane.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      pane.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
      reset()
    }
  }, [issue.summary])

  // For VS Code the prompt is copied first, on the click itself: the clipboard is only reachable
  // while this window has the focus, and the app takes it as soon as it opens
  const onStartWork = (anchor: Element) => {
    // No project for this ticket (none at all, or none with its metadata): the settings offer to add one for it
    const resolved = routingFields.length === 0 || !!routing.data
    if (resolved && !target && projects.some((p) => p.manual)) return setPickingProject(true)
    if (projects.length === 0 || (resolved && !target)) return linkRepo(issue.projectKey)
    if (app === 'vscode') void copyText(workPrompt(issue, site, target)).then((ok) => ok && copyPopup.show(anchor))
    startWork.mutate(undefined)
  }

  // A ticket made with "Create & start working" starts as soon as it opens
  const startRef = useRef<HTMLButtonElement>(null)
  // (after every render: only the first one finds the ticket in `pendingStart`)
  useEffect(() => {
    if (pendingStart.delete(issue.key) && startRef.current) onStartWork(startRef.current)
  })

  // Which fields to show, and in what order, is chosen in the settings
  const shownFields = useTicketFields((s) => s.fields).filter((f) => f.visible)

  // Fields of the user's Jira (custom ones included) are read live: again whenever the ticket changes
  const jiraKeys = shownFields.filter((f) => isJiraField(f.id)).map((f) => jiraKeyOf(f.id))
  const jiraValues = useQuery({
    queryKey: ['field-values', issue.key, issue.updated, jiraKeys.join(',')],
    queryFn: () => api.getFieldValues(issue.key, jiraKeys),
    enabled: jiraKeys.length > 0,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })

  const fieldValues: Record<BuiltinFieldId, ReactNode> = {
    status: <StatusMenu issue={issue} />,
    priority: issue.priority?.name ?? '—',
    due: issue.dueDate ? (
      <span className={cn(isOverdue(issue.dueDate) && 'font-medium text-destructive')}>
        {formatDay(issue.dueDate)}
      </span>
    ) : (
      '—'
    ),
    // Nothing to change until the detail says who has it
    assignee: detail ? <AssigneeMenu issue={issue} person={detail.assignee} /> : <PersonLabel person={undefined} />,
    reporter: <PersonLabel person={detail?.reporter} />,
    updated: timeAgo(issue.updated),
    // Nothing until the detail has loaded, so a dash doesn't flash before the real value
    labels: detail ? (
      detail.labels.length > 0 ? (
        <span className="flex flex-wrap gap-1">
          {detail.labels.map((label) => (
            <span key={label} className="rounded bg-muted px-1.5 py-0.5 text-xs">
              {label}
            </span>
          ))}
        </span>
      ) : (
        '—'
      )
    ) : null,
    project: issue.projectKey,
    created: detail ? (
      <span title={new Date(detail.created).toLocaleString()}>{timeAgo(detail.created)}</span>
    ) : null,
  }

  // Newest first: the latest comment is usually what you came for
  const comments = detail ? [...detail.comments].reverse() : []

  return (
    // The padding is here rather than on the pane that scrolls: a row that sticks at the top then sticks flush with it
    <div ref={paneRef} data-part="detail" className="px-6 pb-16 pt-4">
      <div className="mx-auto max-w-3xl">
        {/*
          Stays at the top while the ticket scrolls, on one row: the key, the title once the big one has scrolled away
          (it shrinks to what is left), and the buttons. It reaches over the sides' padding (-mx-6) so that nothing shows
          around it.
        */}
        <div
          className={cn(
            // 45px, border included: the height of the search bar of the sidebar, so that their bottom borders line up.
            // Above the timer's row (z-10, below it in the page): what opens from the header, the agents menu, drops over it
            'sticky top-0 z-20 -mx-6 box-border flex h-[45px] items-center bg-background px-6',
            titleScrolled && 'border-b shadow-sm',
          )}
        >
          <div className="flex w-full items-center gap-2 text-sm text-muted-foreground">
            <TicketKey issueKey={issue.key} className="font-medium" />
            <span>·</span>
            <span className="shrink-0">{issue.issueType.name}</span>
            {detail?.parent && (
              <>
                <span>·</span>
                <TicketKey
                  issueKey={detail.parent.key}
                  title={`${detail.parent.summary}\nClick to copy · Ctrl+click to open in the side view`}
                />
              </>
            )}
            {/* The big title goes up into the row: see the effect above */}
            <div ref={slotRef} className="relative h-5 min-w-0 flex-1 overflow-hidden" aria-hidden={!titleScrolled}>
              <div
                ref={flyRef}
                className={cn(
                  'absolute left-0 top-0 line-clamp-1 w-full overflow-hidden text-sm font-semibold text-foreground transition-[transform,opacity] duration-200 ease-out data-[fly=true]:transition-none motion-reduce:transition-none',
                  titleScrolled ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0',
                )}
                title={issue.summary}
              >
                {issue.summary}
              </div>
            </div>
            <div className="ml-auto flex shrink-0 gap-1">
              {sprocketReady && sprocketPrefs.button && (
                <AgentsMenu issue={issue} worktreeFolder={worktreeFolder} trigger="header" />
              )}
              <MenuButton
                action={{
                  title:
                    projects.length === 0
                      ? 'Set up a project to start working'
                      : target
                        ? `Start working in ${target.name} (${target.path}): worktree and ${appName}`
                        : routing.isPending && routingFields.length > 0
                          ? `Start working: worktree and ${appName}`
                          : projects.some((p) => p.manual)
                            ? 'Pick the project of this ticket to start working'
                            : 'No project has the metadata of this ticket yet: see the settings',
                  'aria-label': 'Start working on this ticket',
                  ref: startRef,
                  disabled: startWork.isPending,
                  onClick: (e) => onStartWork(e.currentTarget),
                  children: startWork.isPending ? <Spinner /> : <LauncherOutline id={app} className="size-4" />,
                }}
                caret={{
                  title: chosen ? `Worked on in ${chosen.name} (picked by hand)` : 'Which project this ticket is worked on in',
                  'aria-label': 'Project of this ticket',
                }}
                open={pickingProject}
                onOpenChange={setPickingProject}
                menuClassName="w-72"
                menu={
                  projects.length > 0 && (
                    <ProjectMenu
                      issueKey={issue.key}
                      projects={projects}
                      chosenId={chosen?.id}
                      automatic={chosen ? undefined : routingFields.length === 0 || routing.data ? (target ?? null) : undefined}
                      onDone={() => setPickingProject(false)}
                    />
                  )
                }
              />
              <PinButton issueKey={issue.key} />
              <Button
                variant="outline"
                size="icon"
                title="Edit metadata"
                aria-label="Edit metadata"
                onClick={() => moves.edit([issue])}
              >
                <SlidersHorizontal className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                title="Refresh this ticket (Ctrl+R)"
                aria-label="Refresh this ticket"
                disabled={refreshing}
                onClick={refresh}
              >
                <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
              </Button>
              {childIssues.length > 0 && (
                <Button
                  variant="outline"
                  size="icon"
                  title={isTreeRoot ? 'Show in tree' : 'Open as tree'}
                  aria-label={isTreeRoot ? 'Show in tree' : 'Open as tree'}
                  onClick={() => onOpenAsTree(issue)}
                >
                  <ListTree className="size-3.5" />
                </Button>
              )}
              <Button
                variant="outline"
                size="icon"
                title="Open in Jira"
                aria-label="Open in Jira"
                onClick={() => openUrl(issue.url)}
              >
                <ExternalLink className="size-3.5" />
              </Button>
            </div>
          </div>
        </div>
        <h1 ref={titleRef} data-part="detail-title" className="mt-2 text-xl font-semibold">
          {issue.summary}
        </h1>

        {copyPopup.popup}

        <div role="status" className="empty:hidden">
          {startWork.isPending && (
            <p className="mt-2 text-xs text-muted-foreground">Setting up the worktree and opening {appName}…</p>
          )}
          {started && (
            <p className="mt-2 text-xs text-muted-foreground">
              Worktree {started.worktree.created ? 'created' : 'already there'} at {started.worktree.path}.{' '}
              {started.app === 'herdr' ? (
                started.alreadyOpen ? (
                  'It is already open in herdr: showing it instead of opening another.'
                ) : started.promptSent ? (
                  'Claude Code was started in herdr with the prompt.'
                ) : (
                  <>
                    herdr couldn't hand the prompt to Claude Code.{' '}
                    <button
                      type="button"
                      className="underline hover:text-foreground"
                      onClick={(e) => {
                        const anchor = e.currentTarget
                        void copyText(workPrompt(issue, site, target)).then((ok) => ok && copyPopup.show(anchor))
                      }}
                    >
                      Copy it
                    </button>{' '}
                    to paste there.
                  </>
                )
              ) : (
                'The prompt for Claude Code is on your clipboard.'
              )}
            </p>
          )}
          {startWork.error && !worktreeConflict && (
            <p className="mt-2 text-xs text-destructive">{startWork.error.message}</p>
          )}
        </div>

        {worktreeConflict && (
          <WorktreeConflictDialog
            issueKey={issue.key}
            app={app}
            conflict={worktreeConflict}
            busy={startWork.isPending}
            error={startWork.error?.message}
            onChoose={(strategy) => startWork.mutate(strategy)}
            onCancel={() => {
              setWorktreeConflict(null)
              startWork.reset()
            }}
          />
        )}

        {shownFields.length > 0 && (
          <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {shownFields.map((field) => {
              if (!isJiraField(field.id)) {
                return (
                  <Field key={field.id} label={fieldLabel(field)}>
                    {fieldValues[field.id as BuiltinFieldId]}
                  </Field>
                )
              }
              const values = jiraValues.data?.[jiraKeyOf(field.id)]
              return (
                <Field key={field.id} label={fieldLabel(field)} wide={!!values && isWideValue(values)}>
                  {jiraValues.error ? (
                    <span className="text-destructive" title={jiraValues.error.message}>
                      Unavailable
                    </span>
                  ) : values ? (
                    <JiraFieldValue values={values} />
                  ) : null}
                </Field>
              )
            })}
          </dl>
        )}

        <TimeTracker issueKey={issue.key} />

        {sprocketReady && sprocketPrefs.section && <AgentsSection issue={issue} worktreeFolder={worktreeFolder} />}

        <DevelopmentSection issueKey={issue.key} issueId={issue.id} />

        {isPending && (
          <div className="mt-8 flex justify-center">
            <Spinner className="size-5" />
          </div>
        )}
        {error && <p className="mt-8 text-sm text-destructive">{error.message}</p>}

        {detail && (
          <>
            <section className="group/description mt-8">
              <div className="mb-2 flex items-center gap-1">
                <h2 data-part="section-label" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Description
                </h2>
                {!editingDescription && (
                  <button
                    onClick={() => setEditingDescription(true)}
                    title="Edit description"
                    aria-label="Edit description"
                    className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover/description:opacity-100"
                  >
                    <Pencil className="size-3" />
                  </button>
                )}
              </div>
              {editingDescription ? (
                <DescriptionEditor issueKey={issue.key} onDone={() => setEditingDescription(false)} />
              ) : detail.descriptionHtml ? (
                <JiraHtml html={detail.descriptionHtml} site={site} attachments={detail.attachments} />
              ) : (
                <p className="text-sm text-muted-foreground">No description.</p>
              )}
            </section>

            {childIssues.length > 0 && (
              <section className="mt-8">
                <SectionTitle>
                  Children · {childIssues.length}
                  {children.data?.hasMore && '+'}
                </SectionTitle>
                <ul className="-mx-2">
                  {childIssues.map((child) => (
                    <li key={child.id}>
                      <button
                        // Ctrl/Cmd+click opens the child in the side view
                        onClick={(e) => onOpenIssue(child, e.ctrlKey || e.metaKey)}
                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-accent"
                      >
                        <Icon url={child.issueType.iconUrl} />
                        <TicketKey
                          issueKey={child.key}
                          nested
                          className="shrink-0 text-xs font-medium text-muted-foreground"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm">{child.summary}</span>
                        <StatusPill status={child.status} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {detail.attachments.length > 0 && (
              <section className="mt-8">
                <SectionTitle>Attachments · {detail.attachments.length}</SectionTitle>
                <ul className="space-y-1">
                  {detail.attachments.map((a) => {
                    const kind = mediaKind(a.mimeType)
                    const Kind = kind === 'video' ? Film : kind === 'image' ? ImageIcon : Paperclip
                    const original = `${site}/rest/api/3/attachment/content/${a.id}`
                    return (
                      <li key={a.id} className="flex items-center gap-1">
                        <button
                          className="flex min-w-0 flex-1 items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-accent"
                          title={kind ? 'Look at it here' : 'Open it in the browser'}
                          // A picture or a video is looked at here; any other file goes to the browser
                          onClick={() =>
                            kind
                              ? useMediaViewer
                                  .getState()
                                  .open({ kind, src: mediaUrl(`/rest/api/3/attachment/content/${a.id}`), title: a.filename })
                              : openUrl(original)
                          }
                        >
                          <Kind className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{a.filename}</span>
                          <span className="ml-auto shrink-0 text-xs text-muted-foreground">{formatSize(a.size)}</span>
                        </button>
                        {kind && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            title="Open in the browser"
                            aria-label={`Open ${a.filename} in the browser`}
                            onClick={() => openUrl(original)}
                          >
                            <ExternalLink />
                          </Button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            <section className="mt-8">
              <div className="mb-2 flex items-center">
                <button
                  onClick={() => setCommentsOpen((open) => !open)}
                  aria-expanded={commentsOpen}
                  className="-ml-1 flex items-center gap-1 rounded px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground"
                >
                  <ChevronRight className={cn('size-4 transition-transform', commentsOpen && 'rotate-90')} />
                  Comments · {comments.length}
                </button>
                {!commenting && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    title="Add comment (Ctrl+M)"
                    onClick={() => {
                      // The new comment is the point, so the thread opens with the editor
                      setCommentsOpen(true)
                      setCommenting(true)
                    }}
                  >
                    <MessageSquarePlus />
                    Add comment
                  </Button>
                )}
              </div>
              {commenting && (
                // scroll-mt/mb keep the editor clear of the row that sticks at the top
                <div ref={newCommentRef} className="scroll-mb-4 scroll-mt-14">
                  <CommentEditor issueKey={issue.key} onDone={() => setCommenting(false)} />
                </div>
              )}
              {commentsOpen && comments.length === 0 && !commenting && (
                <p className="text-sm text-muted-foreground">No comments yet.</p>
              )}
              <ul className="space-y-5">
                {/* Not rendered while collapsed, so their images aren't fetched either */}
                {(commentsOpen ? comments : []).map((c) => (
                  <li key={c.id} className="group/comment flex gap-3">
                    {c.author?.avatarUrl ? (
                      <img src={c.author.avatarUrl} alt="" className="mt-0.5 size-7 shrink-0 rounded-full" />
                    ) : (
                      <div className="mt-0.5 size-7 shrink-0 rounded-full bg-muted" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2 text-sm">
                        <span className="font-medium">{c.author?.displayName ?? 'Unknown'}</span>
                        {isFromSprocket(c.bodyHtml) && (
                          <span className="rounded px-1.5 py-px text-[10px] font-semibold uppercase" style={{ background: 'var(--sp-lit-bg)', color: 'var(--sp-accent)' }}>
                            via Sprocket
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground" title={new Date(c.created).toLocaleString()}>
                          {timeAgo(c.created)}
                          {c.updated !== c.created && ' · edited'}
                        </span>
                        {editingComment !== c.id && myAccountId && c.author?.accountId === myAccountId && (
                          <button
                            onClick={() => setEditingComment(c.id)}
                            title="Edit comment"
                            aria-label="Edit comment"
                            className="self-center rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover/comment:opacity-100"
                          >
                            <Pencil className="size-3" />
                          </button>
                        )}
                        {editingComment !== c.id && myAccountId && c.author?.accountId === myAccountId && (
                          <button
                            onClick={() => setDeletingComment(c.id)}
                            title="Delete comment"
                            aria-label="Delete comment"
                            className="-ml-1 self-center rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent hover:text-destructive focus-visible:opacity-100 group-hover/comment:opacity-100"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                      </div>
                      {editingComment === c.id ? (
                        <div className="mt-2">
                          <CommentEditor issueKey={issue.key} commentId={c.id} onDone={() => setEditingComment(null)} />
                        </div>
                      ) : (
                        <JiraHtml html={c.bodyHtml} site={site} attachments={detail.attachments} className="mt-1" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {deletingComment && (
                <DeleteCommentDialog
                  issueKey={issue.key}
                  commentId={deletingComment}
                  onClose={() => setDeletingComment(null)}
                />
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
