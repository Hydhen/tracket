import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, ExternalLink } from 'lucide-react'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSession } from '@/features/auth/useSession'
import { api, type ApiError, type IssueSummary, type SprocketJobState, type SprocketRun, type SprocketStep } from '@/lib/api'
import { timeAgo } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { AgentChat } from './AgentChat'
import { AgentQuestion } from './AgentQuestion'
import { AgentsMenu } from './AgentsMenu'
import { askedQuestions } from './questions'
import { RunBoard } from './RunBoard'
import { useTicketRuns } from './useSprocket'

type StepState = SprocketJobState | 'pending'

const STATE_LABEL: Record<StepState, string> = {
  done: 'Done',
  running: 'Running',
  waiting: 'Needs you',
  failed: 'Failed',
  rejected: 'Rejected',
  stopped: 'Stopped',
  interrupted: 'Interrupted',
  pending: 'Not started',
}

const DOT_COLOR: Partial<Record<StepState, string>> = {
  done: 'var(--sp-ok)',
  running: 'var(--sp-run)',
  waiting: 'var(--sp-lit)',
  failed: 'var(--sp-fail)',
  rejected: 'var(--sp-fail)',
  interrupted: 'var(--sp-lit)',
}

const RUN_PILL: Record<SprocketRun['state'], [string, string, string]> = {
  running: ['Running', 'var(--sp-act-bg)', 'var(--sp-act-fg)'],
  waiting: ['Needs you', 'var(--sp-lit-bg)', 'var(--sp-lit)'],
  passed: ['Passed', 'var(--sp-done-bg)', 'var(--sp-done-fg)'],
  failed: ['Failed', 'var(--sp-fail-bg)', 'var(--sp-fail)'],
  cancelled: ['Cancelled', 'var(--muted)', 'var(--muted-foreground)'],
  interrupted: ['Interrupted', 'var(--sp-lit-bg)', 'var(--sp-lit)'],
}

function Dot({ state }: { state: StepState }) {
  const color = DOT_COLOR[state]
  return (
    <span
      aria-hidden
      className="size-2 shrink-0 rounded-full"
      style={color ? { background: color, boxShadow: `0 0 6px ${color}` } : { border: '1.5px solid var(--sp-idle)' }}
    />
  )
}

/** A step's state: its latest job outside loops that wasn't done again since (a retry or a rejection supersedes it). */
const stepState = (run: SprocketRun, stepId: string): StepState => {
  const jobs = run.jobs.filter((j) => j.stepId === stepId && !j.superseded)
  return (jobs.filter((j) => !j.scope).at(-1) ?? jobs.at(-1))?.state ?? 'pending'
}

/** A loop's items done, out of those started: `2/3`. */
function loopBadge(run: SprocketRun, step: SprocketStep): string | null {
  const prefix = `${step.id}[`
  const items = run.jobs.filter((j) => !j.superseded && j.scope?.startsWith(prefix))
  const scopes = new Set(items.map((j) => j.scope))
  if (scopes.size === 0) return null
  const last = step.steps?.at(-1)?.id
  const done = new Set(items.filter((j) => j.stepId === last && j.state === 'done').map((j) => j.scope)).size
  return `${done}/${scopes.size}`
}

/** What one stage of the run shows: the step, or each step of its branches stacked when they run side by side. */
const stageSteps = (step: SprocketStep): SprocketStep[] => (step.kind === 'parallel' ? (step.branches ?? []).flat() : [step])

function StepChip({ run, step }: { run: SprocketRun; step: SprocketStep }) {
  const state = stepState(run, step.id)
  const badge = step.kind === 'forEach' ? loopBadge(run, step) : null
  const who = step.team ? step.team.members.join(', ') : step.agent
  return (
    <span
      title={`${step.id}${who ? ` (${who})` : ''}: ${STATE_LABEL[state]}`}
      className="flex h-[26px] shrink-0 items-center gap-1.5 rounded-md px-2 whitespace-nowrap"
      style={
        state === 'waiting'
          ? { background: 'var(--sp-lit-bg)', boxShadow: 'inset 0 0 0 1px var(--sp-lit-border)' }
          : state === 'running'
            ? { background: 'var(--sp-act-bg)' }
            : undefined
      }
    >
      <Dot state={state} />
      <span
        className="text-xs font-medium"
        style={{ color: state === 'waiting' ? 'var(--sp-lit)' : state === 'pending' ? 'var(--muted-foreground)' : undefined }}
      >
        {step.id}
      </span>
      {badge && <span className="rounded bg-muted px-1 font-mono text-[10px] text-muted-foreground">{badge}</span>}
      {step.team && <span className="rounded bg-muted px-1 text-[10px] text-muted-foreground">team of {step.team.members.length}</span>}
    </span>
  )
}

/** Retry the failed step, stop the run (or close a failed one), from the ticket. */
function RunActions({ run }: { run: SprocketRun }) {
  const queryClient = useQueryClient()
  const me = useSession().data?.displayName ?? 'Tracket'
  const done = () => {
    void queryClient.invalidateQueries({ queryKey: ['sprocket-runs'] })
    void queryClient.invalidateQueries({ queryKey: ['sprocket-tickets'] })
  }
  const failedJob = [...run.jobs].reverse().find((j) => !j.superseded && ['failed', 'interrupted', 'rejected'].includes(j.state))
  const retry = useMutation<void, ApiError>({ mutationFn: () => api.sprocketRetryJob(failedJob?.id ?? ''), onSettled: done })
  const stop = useMutation<void, ApiError>({ mutationFn: () => api.sprocketCancelRun(run.id, me), onSettled: done })
  const stopped = run.state === 'failed' || run.state === 'interrupted'
  const canStop = run.state === 'running' || run.state === 'waiting' || stopped
  if (!canStop) return null
  const error = retry.error ?? stop.error
  return (
    <div className="flex flex-wrap items-center gap-2 border-t px-3.5 py-2.5">
      {stopped && failedJob && (
        <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate()}>
          Retry {failedJob.stepId.split('~')[0]}
        </Button>
      )}
      <Button size="sm" variant="ghost" disabled={stop.isPending} onClick={() => stop.mutate()}>
        {stopped ? 'Close the run' : 'Stop the run'}
      </Button>
      {error && <span className="text-xs text-destructive">{error.message}</span>}
    </div>
  )
}

/** Every step, those inside conditions and loops too. */
const allSteps = (steps: SprocketStep[]): SprocketStep[] =>
  steps.flatMap((s) => [s, ...allSteps([...(s.then ?? []), ...(s.else ?? []), ...(s.steps ?? []), ...(s.branches ?? []).flat()])])

/**
 * Who works in a run: each step's agent type, and each member of a team step. A team member's jobs, like the
 * answers an agent asked another agent type for, have the step id `<step>~<agent type>`.
 */
const workers = (run: SprocketRun) =>
  allSteps(run.steps).flatMap((s) =>
    s.team ? s.team.members.map((m) => ({ key: `${s.id}~${m}`, agent: m, stepId: `${s.id}~${m}` })) : s.agent ? [{ key: s.id, agent: s.agent, stepId: s.id }] : [],
  )

/** How long Undo is offered after Allow, Deny, Approve or Reject; Sprocket holds the decision that long. */
const UNDO_SECONDS = 8

/** The tool call an agent asks to make, in a line: its command, file, pattern or address, else Sprocket's summary. */
function askedFor(approval: SprocketRun['approvals'][number]): string {
  const input = approval.input
  for (const key of ['command', 'file_path', 'pattern', 'url', 'query', 'description']) {
    const value = input?.[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return approval.summary
}

/**
 * What was decided, until Sprocket tells the agent: counts down the seconds in which Undo works. Only shown while the
 * decision is held, so it starts counting when it appears.
 */
function HeldNote({ until, said, who, pending, onUndo }: { until: string; said: ReactNode; who: string; pending: boolean; onUndo: () => void }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000))
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span className="min-w-0 flex-1 font-medium">
        {said}
        <span className="font-normal text-muted-foreground"> · {who} hears of it in {left} s</span>
      </span>
      <Button size="sm" variant="ghost" disabled={pending} onClick={onUndo}>
        Undo
      </Button>
    </div>
  )
}

/**
 * A step or tool call waiting for someone. A tool ask offers Allow once, Always allow in this workflow and Deny; a step
 * Approve and Reject… (which asks for a reason first). A decision is held a few seconds, with Undo, before the agent
 * hears of it. "Ask" opens the conversation with the agent that is asking.
 * An agent's question (AskUserQuestion) shows its options instead: the answer goes back to the agent, and Don't answer
 * tells it to decide by itself.
 */
function Waiting({ run, approval, onAsk }: { run: SprocketRun; approval: SprocketRun['approvals'][number]; onAsk: (stepId: string) => void }) {
  const queryClient = useQueryClient()
  const me = useSession().data?.displayName ?? 'Tracket'
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [always, setAlways] = useState(false)
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['sprocket-runs'] })
    void queryClient.invalidateQueries({ queryKey: ['sprocket-tickets'] })
  }
  const decide = useMutation<void, ApiError, { approve: boolean; always?: boolean; answer?: string }>({
    mutationFn: ({ approve, always, answer }) => api.sprocketDecide(approval.id, approve, me, answer ?? reason, { always, undoSeconds: UNDO_SECONDS }),
    onSettled: refresh,
  })
  const undo = useMutation<void, ApiError>({ mutationFn: () => api.sprocketUndo(approval.id, me), onSettled: refresh })
  const job = run.jobs.find((j) => j.id === approval.jobId)
  const [stepId, asked] = (job?.stepId ?? '').split('~')
  const step = allSteps(run.steps).find((s) => s.id === stepId)
  const who = asked && asked !== 'you' ? asked : (step?.agent ?? 'The agent')
  const isTool = approval.kind === 'tool'
  const questions = isTool ? askedQuestions(approval.toolName, approval.input) : null
  const title = questions
    ? `${who} asks you ${questions.length > 1 ? 'questions' : 'a question'}`
    : isTool
      ? `${who} wants to use ${approval.toolName}`
      : `${step?.id ?? 'A step'} waits for your approval`
  const action = isTool && !questions ? askedFor(approval) : ''
  const summary = isTool ? '' : approval.summary
  const talkTo = job ? `${stepId}${asked && asked !== 'you' ? `~${asked}` : ''}` : null
  const held = approval.held

  return (
    <div className="mx-3.5 mb-3.5 flex flex-col gap-2.5 rounded-lg border p-3" style={held ? undefined : { background: 'var(--sp-lit-bg)', borderColor: 'var(--sp-lit-border)' }}>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="flex min-w-60 flex-1 flex-col gap-0.5">
          <span className="text-[13px] font-medium">{title}</span>
          {summary && <span className="line-clamp-2 text-xs text-muted-foreground">{summary}</span>}
        </span>
        {!held && (
          <>
            {!questions && (
              <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ approve: true })}>
                {isTool ? 'Allow once' : 'Approve'}
              </Button>
            )}
            {isTool && !questions && (
              <Button
                size="sm"
                variant="outline"
                disabled={decide.isPending}
                title="Allows this call again, when this step asks for it again in this workflow, without asking you"
                onClick={() => {
                  setAlways(true)
                  decide.mutate({ approve: true, always: true })
                }}
              >
                Always allow in this workflow
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={decide.isPending}
              title={questions ? 'The agent decides by itself and says what it assumed' : undefined}
              onClick={() => (rejecting || isTool ? decide.mutate({ approve: false }) : setRejecting(true))}
            >
              {questions ? "Don't answer" : isTool ? 'Deny' : rejecting ? 'Reject' : 'Reject…'}
            </Button>
            {talkTo && (
              <Button size="sm" variant="ghost" onClick={() => onAsk(talkTo)}>
                Ask {who}
              </Button>
            )}
          </>
        )}
      </div>
      {action && <span className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs break-words">{action}</span>}
      {questions && !held && <AgentQuestion questions={questions} pending={decide.isPending} onSend={(answer) => decide.mutate({ approve: true, answer })} />}
      {!held && rejecting && !isTool && (
        <Input
          autoFocus
          aria-label="Reason, sent to the agent"
          placeholder="What to change (optional, sent back to the agent)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && decide.mutate({ approve: false })}
        />
      )}
      {held && (
        <HeldNote
          until={held.until}
          who={who}
          pending={undo.isPending}
          onUndo={() => undo.mutate()}
          said={
            <span style={{ color: held.decision === 'approve' ? 'var(--sp-ok)' : 'var(--sp-fail)' }}>
              {questions
                ? held.decision === 'approve'
                  ? 'Answered'
                  : 'Not answered'
                : held.decision === 'approve'
                  ? isTool
                    ? always
                      ? 'Always allowed'
                      : 'Allowed'
                    : 'Approved'
                  : isTool
                    ? 'Denied'
                    : 'Rejected'}
              {held.by === me ? '' : ` by ${held.by}`}
            </span>
          }
        />
      )}
      {(decide.error ?? undo.error) && <p className="text-xs text-destructive">{(decide.error ?? undo.error)?.message}</p>}
    </div>
  )
}

/** The latest job of a step that wasn't done again since: the one to talk to (as `stepState` picks the one to show). */
const latestJob = (run: SprocketRun, stepId: string) => {
  const jobs = run.jobs.filter((j) => j.stepId === stepId && !j.superseded)
  return jobs.filter((j) => !j.scope).at(-1) ?? jobs.at(-1)
}

/** Where the run stands: Running, Needs you, Passed…, or Not running when the ticket has none */
function RunPill({ state, className }: { state: SprocketRun['state'] | 'none'; className?: string }) {
  const [label, background, color] =
    state === 'none' ? (['Not running', 'var(--muted)', 'var(--muted-foreground)'] as const) : RUN_PILL[state]
  return (
    <span
      className={cn('shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium uppercase', className)}
      style={{ background, color }}
    >
      {label}
    </span>
  )
}

/**
 * Agents · Sprocket: the ticket's latest run, its steps and what waits for you, as Sprocket reports them.
 * Shown when signed in to Sprocket (Settings › Sprocket). Folded until opened, with where the run stands on the row.
 */
export function AgentsSection({ issue, worktreeFolder }: { issue: IssueSummary; worktreeFolder: () => Promise<string> }) {
  const runs = useTicketRuns(issue.key, true)
  const run = runs.data?.[0]
  const [openError, setOpenError] = useState<string | null>(null)
  // The agent whose conversation is open, in the run it was opened in
  const [talk, setTalk] = useState<{ runId: string; key: string } | null>(null)
  const talking = run && talk?.runId === run.id ? workers(run).find((w) => w.key === talk.key) : undefined
  const talkingJob = run && talking ? latestJob(run, talking.stepId) : undefined
  const [open, setOpen] = useState(false)
  // Folded with nothing shown under its row: the row then has no room to leave below it
  const folded = !open && !runs.error && !openError
  const title = (
    <h2
      id="agents-heading"
      className="text-xs font-medium uppercase tracking-wide text-muted-foreground transition-colors group-hover/fold:text-foreground"
    >
      Agents
    </h2>
  )

  return (
    // `data-folded` tells the section after it to come closer (see DevelopmentSection)
    <section aria-labelledby="agents-heading" data-folded={folded || undefined} className="mt-8">
      {/* The whole row opens and closes the section; the button in it is how the keyboard gets there */}
      <div className={cn('group/fold flex min-h-6 cursor-pointer items-center gap-2', !folded && 'mb-2')} onClick={() => setOpen((o) => !o)}>
        <button type="button" aria-expanded={open} className="-ml-1 flex items-center gap-1 rounded">
          <ChevronRight
            className={cn('size-4 text-muted-foreground transition-[transform,color] group-hover/fold:text-foreground', open && 'rotate-90')}
          />
          {title}
        </button>
        <span className="text-xs text-muted-foreground">· Sprocket</span>
        {runs.data && (
          <span className="ml-auto flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            {/* Folded: where the run stands, and each of its stages as a dot */}
            {!open && run && (
              <ol aria-label="Run steps" className="flex items-center gap-1.5">
                {run.steps.flatMap(stageSteps).map((step) => {
                  const state = stepState(run, step.id)
                  return (
                    <li key={step.id} title={`${step.id}: ${STATE_LABEL[state]}`} className="flex">
                      <Dot state={state} />
                    </li>
                  )
                })}
              </ol>
            )}
            {!open && <RunPill state={run?.state ?? 'none'} />}
            {run && (
              <span className="flex shrink-0 items-center gap-2">
                {runs.data.length > 1 && `${runs.data.length} runs ·`}
                <button
                  type="button"
                  title="Show this run in Sprocket"
                  className="flex items-center gap-1 font-medium text-(--sp-accent) hover:underline"
                  onClick={(e) => {
                    // Opens the run in Sprocket, it doesn't fold the section
                    e.stopPropagation()
                    void api.sprocketShowRun(run.id).then(() => setOpenError(null), (err: ApiError) => setOpenError(err.message))
                  }}
                >
                  Open run #{run.number}
                  <ExternalLink className="size-3" />
                </button>
              </span>
            )}
          </span>
        )}
      </div>

      {runs.error && <p className="text-sm text-destructive">{runs.error.message}</p>}
      {openError && <p className="mb-2 text-xs text-destructive">Couldn't open the run in Sprocket: {openError}</p>}

      {open && runs.data && !run && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-dashed px-3.5 py-3 text-[13px] text-muted-foreground">
          <span className="flex-[1_1_260px]">No agent is working on this ticket. Start a workflow and follow it here.</span>
          <AgentsMenu issue={issue} worktreeFolder={worktreeFolder} trigger="section" />
        </div>
      )}

      {run && open && (
        <div className="overflow-hidden rounded-[10px] border bg-card">
          <div className="flex flex-wrap items-center gap-2 px-3.5 pt-3">
            <span className="text-sm font-medium">{run.workflowName}</span>
            <span className="text-xs text-muted-foreground">
              started by {run.startedBy} · {timeAgo(run.startedAt)}
            </span>
            <RunPill state={run.state} className="ml-auto" />
          </div>
          {run.request && (
            <p className="px-3.5 pt-1.5 text-xs text-muted-foreground">
              Asked: <span className="text-foreground">{run.request}</span>
            </p>
          )}

          <ol aria-label="Run steps" className="flex items-center gap-1.5 overflow-x-auto p-3.5">
            {run.steps.map((step, i) => {
              const steps = stageSteps(step)
              // The chevron after a stage lights once all of it is done
              const passed = steps.every((s) => stepState(run, s.id) === 'done')
              return (
                <Fragment key={step.id}>
                  <li className="flex shrink-0 flex-col gap-1" aria-label={steps.length > 1 ? `${step.id}: side by side` : undefined}>
                    {steps.map((s) => (
                      <StepChip key={s.id} run={run} step={s} />
                    ))}
                  </li>
                  {i < run.steps.length - 1 && (
                    <svg aria-hidden viewBox="0 0 24 24" width="14" height="26" fill="none" stroke={passed ? 'var(--sp-accent)' : 'var(--sp-idle)'} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  )}
                </Fragment>
              )
            })}
          </ol>

          {run.approvals.map((a) => (
            <Waiting key={a.id} run={run} approval={a} onAsk={(key) => setTalk({ runId: run.id, key })} />
          ))}
          <RunActions run={run} />

          <div role="tablist" aria-label="Agents of this workflow" className="flex flex-wrap items-center gap-1.5 border-t px-3.5 py-2.5">
            <span className="mr-0.5 text-xs text-muted-foreground">Talk to</span>
            {workers(run).map((w) => {
              const state = stepState(run, w.stepId)
              const job = latestJob(run, w.stepId)
              const on = talking?.key === w.key
              return (
                <button
                  key={w.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  disabled={!job}
                  title={job ? `Talk to ${w.agent}` : `${w.agent} hasn't started`}
                  onClick={() => setTalk(on ? null : { runId: run.id, key: w.key })}
                  className={`flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs text-muted-foreground enabled:hover:bg-accent disabled:opacity-60 ${on ? 'bg-accent' : ''}`}
                >
                  <Dot state={state} />
                  <span className="font-medium text-foreground">{w.agent}</span>
                  {STATE_LABEL[state].toLowerCase()}
                </button>
              )
            })}
          </div>
          {talking && talkingJob && (
            <AgentChat
              key={talkingJob.id}
              run={run}
              agent={talking.agent}
              sub={STATE_LABEL[stepState(run, talking.stepId)]}
              jobId={talkingJob.id}
              onClose={() => setTalk(null)}
            />
          )}
          <RunBoard run={run} />
        </div>
      )}
    </section>
  )
}
