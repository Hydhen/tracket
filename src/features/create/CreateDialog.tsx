import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Spinner } from '@/components/Spinner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCreateDefaults } from '@/features/bulk/defaultFields'
import { emptyDraft } from '@/features/bulk/edits'
import { SprocketMark } from '@/features/sprocket/SprocketMark'
import { defaultWorkflow, useSprocketPrefs, useSprocketReady, useSprocketWorkflows } from '@/features/sprocket/useSprocket'
import { useProjects } from '@/features/workspace/repos'
import { PROJECT_FIELD, type WorkProject } from '@/features/workspace/routing'
import { api, type CreateType, type IssueSummary, type SprocketQuestion } from '@/lib/api'
import { cn } from '@/lib/utils'
import { DEFAULT_PRIORITIES, draftQuestion, parseDraft, similarJql, type Draft } from './draft'
import { extraChanges, seedDrafts, type ExtraDrafts } from './extraChanges'
import { ExtraFields } from './ExtraFields'

const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/
const POLL_MS = 1500

/** What happens once the ticket is in Jira */
export type AfterCreate = 'open' | 'start' | 'workflow'

export interface CreatedTicket {
  key: string
  url: string
  after: AfterCreate
  /** What went through besides the ticket: "with 3 sub-tasks", fields left out… */
  notes: string[]
  errors: string[]
  /** For `workflow`: the project's default workflow */
  workflow?: { id: string; name: string }
}

type Step = 'write' | 'drafting' | 'draft'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const lastAnswer = (q: SprocketQuestion) => q.turns[q.turns.length - 1]?.answer ?? ''

/** The Quick start project (repository) linked to the Jira project alone, if there is one */
const jiraProjectRepo = (repos: WorkProject[], projectKey: string) =>
  repos.find((p) => p.when.length === 1 && p.when[0].field === PROJECT_FIELD && p.when[0].value === projectKey) ??
  repos.find((p) => p.when.some((c) => c.field === PROJECT_FIELD && c.value === projectKey))

/**
 * New ticket (Ctrl N): write it yourself and create it, or write a sentence and let one of Sprocket's agents draft the
 * fields, the description and sub-tasks, and point out a duplicate. Nothing reaches Jira until you choose.
 */
export function CreateDialog({
  me,
  account,
  myIssues,
  defaultProject,
  onCreated,
  onOpenTicket,
  onClose,
}: {
  /** Your name, for Sprocket */
  me: string
  /** You, for the fields of the create screen that pick a person */
  account: { accountId: string; displayName: string }
  myIssues: IssueSummary[]
  defaultProject: string | undefined
  onCreated: (ticket: CreatedTicket) => void
  /** Opens an existing ticket (the duplicate), after "Comment there instead" */
  onOpenTicket: (key: string) => void
  onClose: () => void
}) {
  const [step, setStep] = useState<Step>('write')
  const [projectKey, setProjectKey] = useState(defaultProject ?? myIssues[0]?.projectKey ?? '')
  // '' lets the agent choose, when drafting
  const [typeId, setTypeId] = useState('')
  const [note, setNote] = useState('')
  const [summary, setSummary] = useState('')
  const [description, setDescription] = useState('')
  const [related, setRelated] = useState<string[]>([])
  const [linkInput, setLinkInput] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  // Drafting
  const ready = useSprocketReady()
  const prefs = useSprocketPrefs()
  // The repository the ticket is worked in: picked here (it is then the ticket's project, as picked by hand on a
  // ticket), else the one linked to its Jira project
  const repos = useProjects((s) => s.projects)
  const [repoId, setRepoId] = useState('')
  const automaticRepo = jiraProjectRepo(repos, projectKey)
  const repo = repos.find((p) => p.id === repoId) ?? automaticRepo
  const folder = repo?.path
  const canDraft = ready && prefs.draft
  const [useAgent, setUseAgent] = useState(true)
  const drafting = canDraft && useAgent && !!folder
  const [stage, setStage] = useState<'similar' | 'agent'>('similar')
  const [question, setQuestion] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [candidates, setCandidates] = useState<string[]>([])
  const [subtasksOn, setSubtasksOn] = useState<boolean[]>([])
  const [labels, setLabels] = useState('')
  const [priority, setPriority] = useState<string>('')
  const [linkDuplicate, setLinkDuplicate] = useState(false)
  const [ask, setAsk] = useState('')
  const [revising, setRevising] = useState(false)
  // Set when the dialog closes: a poll still running stops there
  const closed = useRef(false)

  const workflows = useSprocketWorkflows(ready)
  const workflow = defaultWorkflow(workflows.data, prefs, projectKey, repo?.id)

  const projects = useQuery({ queryKey: ['projects'], queryFn: api.listProjects, staleTime: 10 * 60_000 })
  const types = useQuery({
    queryKey: ['create-types', projectKey],
    queryFn: () => api.getCreateTypes(projectKey),
    enabled: projectKey !== '',
    staleTime: 10 * 60_000,
  })
  const mainTypes = (types.data ?? []).filter((t) => !t.subtask)
  // The priorities the project's create screen offers (in the site's language), for the agent and the menu
  const firstType = mainTypes[0]?.id
  const screenPriorities = useQuery({
    queryKey: ['create-priorities', projectKey, firstType],
    queryFn: () => api.getCreatePriorities(projectKey, firstType!),
    enabled: !!firstType,
    staleTime: 10 * 60_000,
  })
  const priorities = screenPriorities.data?.length ? screenPriorities.data : DEFAULT_PRIORITIES
  const subtaskType = (types.data ?? []).find((t) => t.subtask)
  // What the create screen insists on beyond the dialog's own fields (a custom field, say): asked for the type that
  // will be created, which is the first one until another is picked
  const [extraDrafts, setExtraDrafts] = useState<ExtraDrafts>({})
  const createType = mainTypes.find((t) => t.id === typeId) ?? mainTypes[0]
  const extras = useQuery({
    queryKey: ['create-extras', projectKey, createType?.id],
    queryFn: () => api.getCreateExtras(projectKey, createType!.id),
    enabled: !!createType,
    staleTime: 10 * 60_000,
  })
  // Settings › New ticket: what the fields start with, for those nothing was typed in yet
  const extraDefaults = useCreateDefaults((s) => s.fields)
  const shownDrafts = seedDrafts(extras.data, extraDefaults, extraDrafts)
  const filled = extraChanges(extras.data, shownDrafts)
  // A screen that couldn't be read doesn't stop the ticket: Jira says what it lacks if it refuses
  const extrasReady = !createType || extras.isError || (!!extras.data && filled.complete)
  const extraFields = extras.data && (
    <ExtraFields
      extras={extras.data}
      drafts={shownDrafts}
      projectKey={projectKey}
      me={account}
      // Editing a field starts from what it shows, a default included
      onDraft={(key, patch) =>
        setExtraDrafts((prev) => ({ ...prev, [key]: { ...(prev[key] ?? shownDrafts[key] ?? emptyDraft), ...patch } }))
      }
    />
  )
  const projectName = projects.data?.find((p) => p.key === projectKey)?.name ?? projectKey

  const close = () => {
    closed.current = true
    if (question && (step === 'drafting' || revising)) void api.sprocketCancelQuestion(question).catch(() => {})
    onClose()
  }
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  /** Waits for the agent's turn to end; the question as it ends */
  const waitFor = async (id: string) => {
    for (;;) {
      await sleep(POLL_MS)
      if (closed.current) throw new Error('closed')
      const q = await api.sprocketQuestion(id)
      if (q.state !== 'running') return q
    }
  }

  /** Takes the draft from the agent's answer; false when there was none */
  const takeDraft = (q: SprocketQuestion, keys: string[]) => {
    if (q.state !== 'done') {
      setError(q.error ?? `The agent's answer ${q.state === 'stopped' ? 'was stopped' : 'failed'}.`)
      return false
    }
    const d = parseDraft(lastAnswer(q), keys, priorities)
    if (!d) {
      setError("The agent's answer had no draft in it. Try again, or write the ticket yourself.")
      return false
    }
    setDraft(d)
    setSummary(d.title)
    setDescription(d.description)
    setLabels(d.labels.join(' '))
    setPriority(d.priority ?? '')
    setSubtasksOn(d.subtasks.map(() => true))
    // The type you picked stays; else the agent's, when the project has it
    if (!typeId) {
      const t = mainTypes.find((x) => x.name.toLowerCase() === (d.type ?? '').toLowerCase())
      setTypeId(t?.id ?? mainTypes[0]?.id ?? '')
    }
    return true
  }

  /** The linked tickets, with a key typed in "+ Link ticket" but not added yet */
  const relatedNow = () => {
    const typed = (linkInput ?? '').trim().toUpperCase()
    return ISSUE_KEY.test(typed) && !related.includes(typed) ? [...related, typed] : related
  }

  const startDraft = async () => {
    if (!folder || !note.trim()) return
    const related = relatedNow()
    setRelated(related)
    setLinkInput(null)
    setError(null)
    setStep('drafting')
    setStage('similar')
    try {
      const similar = similarJql(projectKey, note)
      const found = similar ? await api.searchIssues(similar, 8).then((l) => l.issues, () => []) : []
      const linked = related.length
        ? await api.searchIssues(`key in (${related.join(', ')})`, related.length).then((l) => l.issues, () => [])
        : []
      const keys = found.map((i) => i.key).filter((k) => !related.includes(k))
      setCandidates(keys)
      setStage('agent')
      // The agent reads the whole repository: a project's folder can be a package inside it
      const repo = await api.checkRepo(folder)
      const { context, question: text } = draftQuestion({
        note,
        projectKey,
        projectName,
        types: mainTypes.map((t) => t.name),
        priorities,
        related: linked,
        candidates: found.filter((i) => keys.includes(i.key)),
      })
      const q = await api.sprocketAsk({
        agentType: prefs.draftAgent || 'planner',
        folder: repo.root,
        context: repo.subpath ? `${context}\n\nThe project's code is in ${repo.subpath} of this repository.` : context,
        question: text,
        askedBy: me,
      })
      setQuestion(q.id)
      const done = q.state === 'running' ? await waitFor(q.id) : q
      setStep(takeDraft(done, keys) ? 'draft' : 'write')
    } catch (e) {
      if (closed.current) return
      setError(e instanceof Error ? e.message : String(e))
      setStep('write')
    }
  }

  /** Asks the agent to change the draft (or write it again), in the same session */
  const revise = async (request: string) => {
    if (!question) return
    setError(null)
    setRevising(true)
    try {
      await api.sprocketFollowUp(
        question,
        `${request}\n\nAnswer with the whole JSON object again, with the same keys, in a \`\`\`json block.`,
      )
      const done = await waitFor(question)
      takeDraft(done, candidates)
      setAsk('')
    } catch (e) {
      if (!closed.current) setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (!closed.current) setRevising(false)
    }
  }

  const create = async (after: AfterCreate) => {
    const title = summary.trim()
    const type: CreateType | undefined = mainTypes.find((t) => t.id === typeId) ?? mainTypes[0]
    if (!title || !type) return
    const related = relatedNow()
    setError(null)
    setBusy(after)
    try {
      const created = await api.createIssue({
        projectKey,
        issueTypeId: type.id,
        summary: title,
        description,
        priority: step === 'draft' && priority ? priority : null,
        labels: step === 'draft' ? labels.split(/[\s,]+/).filter(Boolean) : [],
        fields: filled.changes,
      })
      const notes: string[] = []
      const errors: string[] = []

      // Sub-tasks, one after the other, in the draft's order
      const subtasks = step === 'draft' && draft ? draft.subtasks.filter((_, i) => subtasksOn[i]) : []
      if (subtasks.length && !subtaskType) errors.push('No sub-task created: the project has no sub-task type')
      else if (subtasks.length && subtaskType) {
        let made = 0
        // What the sub-task type's screen requires too, from what was filled in above when it is the same field
        const subExtras = await api.getCreateExtras(projectKey, subtaskType.id).catch(() => undefined)
        const subFields = extraChanges(subExtras, seedDrafts(subExtras, extraDefaults, shownDrafts)).changes
        for (const s of subtasks) {
          try {
            await api.createIssue({ projectKey, issueTypeId: subtaskType.id, summary: s, parentKey: created.key, fields: subFields })
            made++
          } catch (e) {
            errors.push(`Sub-task "${s}": ${e instanceof Error ? e.message : String(e)}`)
          }
        }
        if (made) notes.push(`with ${made} sub-task${made > 1 ? 's' : ''}`)
      }

      if (created.dropped.length) notes.push(`${created.dropped.join(', ')} left out: not on the project's create screen`)

      const links = [...related, ...(linkDuplicate && draft?.duplicate ? [draft.duplicate.key] : [])]
      for (const key of [...new Set(links)]) {
        try {
          await api.linkIssues(key, created.key)
        } catch (e) {
          errors.push(`Link to ${key}: ${e instanceof Error ? e.message : String(e)}`)
        }
      }
      // Worked in the repository picked here, whatever its metadata say
      if (repoId) useProjects.getState().choose(created.key, repoId)
      closed.current = true
      onCreated({
        key: created.key,
        url: created.url,
        after,
        notes,
        errors,
        workflow: after === 'workflow' && workflow ? { id: workflow.id, name: workflow.name } : undefined,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  /** Adds what was written as a comment on the duplicate, rather than making a ticket */
  const commentOnDuplicate = async () => {
    if (!draft?.duplicate) return
    setBusy('comment')
    try {
      await api.addComment(draft.duplicate.key, note.trim())
      closed.current = true
      onOpenTicket(draft.duplicate.key)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const addLink = (e: FormEvent) => {
    e.preventDefault()
    const key = (linkInput ?? '').trim().toUpperCase()
    if (!ISSUE_KEY.test(key)) return setError(`${key || 'That'} isn't a ticket key like ABC-123`)
    setError(null)
    if (!related.includes(key)) setRelated([...related, key])
    setLinkInput(null)
  }

  const canSubmit =
    !!projectKey && !!mainTypes.length && (drafting ? note.trim() !== '' : summary.trim() !== '' && extrasReady) && !busy
  const submit = () => {
    if (!canSubmit) return
    if (drafting) void startDraft()
    else void create('open')
  }
  // Ctrl+Enter, from whichever field has the focus
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
    e.preventDefault()
    if (step === 'draft') {
      if (!busy && !revising && summary.trim() && extrasReady) void create('open')
    } else if (step === 'write') submit()
  }

  const draftHelp = !ready
    ? null
    : !prefs.draft
      ? null
      : !folder
        ? repos.length > 0
          ? 'Pick the repository it is about to draft with Sprocket: the agent reads its code.'
          : `Link a repository to ${projectKey || 'the project'} in Settings › Quick start to draft with Sprocket: the agent reads its code.`
        : 'An agent looks for similar tickets and drafts the fields, the description and sub-tasks. You review before anything is created.'

  const field = 'flex flex-col gap-1.5'
  const select = 'h-9 rounded-md border bg-transparent px-2 text-sm'
  /** Which repository: Automatic follows the Jira project, as Start working would */
  const repoSelect = (id: string, className: string) => (
    <select
      id={id}
      className={cn(select, className)}
      value={repoId}
      onChange={(e) => setRepoId(e.target.value)}
      title={repo ? repo.path : undefined}
    >
      <option value="">{automaticRepo ? `Automatic (${automaticRepo.name})` : 'Automatic (none)'}</option>
      {repos.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  )
  const by = (why: string) => (
    <span title={why ? `Suggested by Sprocket: ${why}` : 'Suggested by Sprocket'}>
      <SprocketMark className="size-2.5" />
    </span>
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/40 px-4 pb-4 pt-[8vh]"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
        data-part="create-dialog"
        onKeyDown={onKeyDown}
        className={cn(
          'flex w-full flex-col overflow-hidden rounded-xl border bg-background text-foreground shadow-xl',
          step === 'draft' ? 'max-w-5xl' : 'max-w-2xl',
        )}
      >
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <h2 id="create-title" className="text-sm font-semibold">
            New ticket
          </h2>
          {step === 'draft' && (
            <span className="rounded bg-(--sp-lit-bg) px-1.5 py-px text-[11px] font-semibold uppercase text-(--sp-lit)">Draft</span>
          )}
          <Button variant="ghost" size="icon" className="ml-auto size-7" aria-label="Close" onClick={close}>
            <X className="size-3.5" />
          </Button>
        </div>

        {step === 'write' && (
          <>
            <div className="flex flex-col gap-3.5 p-4">
              <div className="flex flex-wrap gap-3">
                <div className={cn(field, 'min-w-40 flex-1')}>
                  <label htmlFor="create-project" className="text-[13px] font-medium">
                    Project
                  </label>
                  <select
                    id="create-project"
                    className={select}
                    value={projectKey}
                    onChange={(e) => {
                      setProjectKey(e.target.value)
                      setTypeId('')
                    }}
                  >
                    {!projectKey && <option value="">Pick a project</option>}
                    {(projects.data ?? (projectKey ? [{ key: projectKey, name: projectKey }] : [])).map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.name} ({p.key})
                      </option>
                    ))}
                  </select>
                </div>
                <div className={cn(field, 'min-w-40 flex-1')}>
                  <label htmlFor="create-type" className="text-[13px] font-medium">
                    Type
                  </label>
                  <select
                    id="create-type"
                    className={select}
                    value={typeId}
                    disabled={!types.data}
                    onChange={(e) => setTypeId(e.target.value)}
                  >
                    {drafting ? <option value="">Let the agent choose</option> : !typeId && <option value="">{mainTypes[0]?.name ?? '…'}</option>}
                    {mainTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {types.isError && <p className="text-xs text-destructive">{types.error.message}</p>}
              {repos.length > 0 && (
                <div className={field}>
                  <label htmlFor="create-repo" className="text-[13px] font-medium">
                    Repository
                  </label>
                  {repoSelect('create-repo', '')}
                  <span className="text-xs text-muted-foreground">
                    Where Start working and Sprocket's agents work on it{repo ? `: ${repo.path}` : ''}
                  </span>
                </div>
              )}

              {drafting ? (
                <div className={field}>
                  <label htmlFor="create-note" className="text-[13px] font-medium">
                    What needs doing? A sentence is enough
                  </label>
                  <textarea
                    id="create-note"
                    rows={4}
                    autoFocus
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="resize-y rounded-md border bg-transparent px-3 py-2.5 text-sm leading-relaxed"
                  />
                </div>
              ) : (
                <>
                  <div className={field}>
                    <label htmlFor="create-summary" className="text-[13px] font-medium">
                      Summary
                    </label>
                    <Input id="create-summary" autoFocus value={summary} maxLength={255} onChange={(e) => setSummary(e.target.value)} />
                  </div>
                  <div className={field}>
                    <label htmlFor="create-description" className="text-[13px] font-medium">
                      Description
                    </label>
                    <textarea
                      id="create-description"
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Jira wiki markup"
                      className="resize-y rounded-md border bg-transparent px-3 py-2.5 text-sm leading-relaxed"
                    />
                  </div>
                  {extraFields}
                </>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Related</span>
                {related.map((key) => (
                  <span key={key} className="inline-flex h-[26px] items-center gap-1 rounded-full bg-muted pl-2.5 pr-1 text-xs">
                    <span className="font-mono">{key}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${key}`}
                      onClick={() => setRelated(related.filter((k) => k !== key))}
                      className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {linkInput === null ? (
                  <button
                    type="button"
                    onClick={() => setLinkInput('')}
                    className="h-[26px] rounded-full border border-dashed px-2 text-xs text-muted-foreground hover:bg-accent"
                  >
                    + Link ticket
                  </button>
                ) : (
                  <form onSubmit={addLink} className="flex items-center gap-1">
                    <Input
                      autoFocus
                      aria-label="Ticket key to link"
                      placeholder="ABC-123"
                      value={linkInput}
                      onChange={(e) => setLinkInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setLinkInput(null))}
                      className="h-[26px] w-28 font-mono text-xs"
                    />
                    <Button type="submit" variant="outline" size="sm" className="h-[26px]">
                      Add
                    </Button>
                  </form>
                )}
              </div>

              {canDraft && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={drafting}
                  disabled={!folder}
                  onClick={() => setUseAgent(!useAgent)}
                  className="flex items-start gap-3 rounded-lg border p-3 text-left disabled:cursor-not-allowed"
                >
                  <span
                    aria-hidden="true"
                    className={cn('relative mt-0.5 h-6 w-10 shrink-0 rounded-full', drafting ? 'bg-(--sp-accent)' : 'bg-(--sp-idle)')}
                  >
                    <span className={cn('absolute top-[3px] size-[18px] rounded-full bg-white transition-[left]', drafting ? 'left-[19px]' : 'left-[3px]')} />
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">Draft with Sprocket</span>
                    <span className="text-xs text-muted-foreground">{draftHelp}</span>
                  </span>
                </button>
              )}
              {error && <p className="text-xs text-destructive">{error}</p>}
            </div>
            <div className="flex items-center gap-2 border-t px-4 py-3">
              <span className="text-xs text-muted-foreground">Ctrl Enter</span>
              <Button variant="outline" size="sm" className="ml-auto" onClick={close}>
                Cancel
              </Button>
              <Button size="sm" disabled={!canSubmit} onClick={submit}>
                {busy ? <Spinner /> : null}
                {drafting ? 'Draft with Sprocket' : 'Create in Jira'}
              </Button>
            </div>
          </>
        )}

        {step === 'drafting' && (
          <div className="flex flex-col gap-3.5 px-4 py-6" role="status">
            <span className="text-sm text-muted-foreground">Sprocket is drafting your ticket…</span>
            <ol aria-label="Drafting steps" className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['Find similar tickets', stage === 'similar' ? 'run' : 'done'],
                  ['Agent drafts', stage === 'agent' ? 'run' : 'wait'],
                  ['Your review', 'wait'],
                ] as const
              ).map(([name, state], i) => (
                <li key={name} className="flex items-center gap-1">
                  {i > 0 && <span className="text-muted-foreground">›</span>}
                  <span
                    className={cn(
                      'flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-medium',
                      state === 'run' && 'bg-(--sp-act-bg)',
                      state === 'wait' && 'text-muted-foreground',
                    )}
                  >
                    <span
                      className={cn(
                        'size-2 rounded-full',
                        state === 'done' && 'bg-(--sp-ok)',
                        state === 'run' && 'animate-pulse bg-(--sp-run)',
                        state === 'wait' && 'border-[1.5px] border-(--sp-idle)',
                      )}
                    />
                    {name}
                  </span>
                </li>
              ))}
            </ol>
            <div>
              <Button variant="outline" size="sm" onClick={close}>
                Stop
              </Button>
            </div>
          </div>
        )}

        {step === 'draft' && draft && (
          <>
            <div className="flex flex-wrap">
              <div className="flex min-w-0 flex-[999_1_460px] flex-col gap-3.5 p-4">
                <div className={field}>
                  <label htmlFor="draft-title" className="text-xs text-muted-foreground">
                    Title
                  </label>
                  <Input
                    id="draft-title"
                    value={summary}
                    maxLength={255}
                    onChange={(e) => setSummary(e.target.value)}
                    className="h-10 text-base font-semibold"
                  />
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
                  <div className={field}>
                    <span className="text-xs text-muted-foreground">Project</span>
                    <span className="text-[13px]">{projectName}</span>
                  </div>
                  {repos.length > 0 && (
                    <div className={field}>
                      <label htmlFor="draft-repo" className="text-xs text-muted-foreground">
                        Repository
                      </label>
                      {repoSelect('draft-repo', 'h-8')}
                    </div>
                  )}
                  <div className={field}>
                    <label htmlFor="draft-type" className="flex items-center gap-1 text-xs text-muted-foreground">
                      Type {draft.type && by(draft.typeWhy)}
                    </label>
                    <select id="draft-type" className={cn(select, 'h-8')} value={typeId} onChange={(e) => setTypeId(e.target.value)}>
                      {mainTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={field}>
                    <label htmlFor="draft-priority" className="flex items-center gap-1 text-xs text-muted-foreground">
                      Priority {draft.priority && by(draft.priorityWhy)}
                    </label>
                    <select id="draft-priority" className={cn(select, 'h-8')} value={priority} onChange={(e) => setPriority(e.target.value)}>
                      <option value="">Project default</option>
                      {priorities.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={field}>
                    <label htmlFor="draft-labels" className="flex items-center gap-1 text-xs text-muted-foreground">
                      Labels {draft.labels.length > 0 && by(draft.labelsWhy)}
                    </label>
                    <Input id="draft-labels" className="h-8 text-[13px]" value={labels} placeholder="none" onChange={(e) => setLabels(e.target.value)} />
                  </div>
                </div>
                {extraFields}
                <div className={field}>
                  <div className="flex items-center gap-2">
                    <label htmlFor="draft-description" className="text-xs text-muted-foreground">
                      Description
                    </label>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto h-6 text-xs"
                      disabled={revising}
                      onClick={() => void revise('Write the draft again from scratch, differently.')}
                    >
                      Regenerate
                    </Button>
                  </div>
                  <textarea
                    id="draft-description"
                    rows={9}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="resize-y rounded-md border bg-transparent px-3 py-2.5 text-[13px] leading-relaxed"
                  />
                </div>
                {draft.subtasks.length > 0 && (
                  <div className={field}>
                    <span className="text-xs text-muted-foreground">
                      Suggested sub-tasks{!subtaskType && ' (this project has no sub-task type: none will be made)'}
                    </span>
                    {draft.subtasks.map((s, i) => (
                      <label key={s} className="flex min-h-7 cursor-pointer items-center gap-2 text-[13px]">
                        <input
                          type="checkbox"
                          className="size-4 accent-(--sp-accent)"
                          checked={subtasksOn[i] ?? false}
                          disabled={!subtaskType}
                          onChange={() => setSubtasksOn(subtasksOn.map((on, j) => (j === i ? !on : on)))}
                        />
                        {s}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <aside className="flex min-w-0 flex-[1_1_260px] flex-col gap-3.5 border-l bg-muted p-4">
                {draft.duplicate && (
                  <div data-part="duplicate" className="flex flex-col gap-2 rounded-lg border border-(--sp-lit-border) bg-(--sp-lit-bg) p-3">
                    <span className="text-xs font-semibold text-(--sp-lit)">Possible duplicate · {draft.duplicate.match}% match</span>
                    <button
                      type="button"
                      className="text-left font-mono text-[13px] font-medium hover:underline"
                      onClick={() => onOpenTicket(draft.duplicate!.key)}
                    >
                      {draft.duplicate.key}
                    </button>
                    {draft.duplicate.why && <span className="text-xs text-muted-foreground">{draft.duplicate.why}</span>}
                    <div className="flex flex-wrap gap-1.5">
                      <Button variant="outline" size="sm" className="h-7 bg-background text-xs" disabled={!!busy} onClick={() => void commentOnDuplicate()}>
                        {busy === 'comment' && <Spinner />}
                        Comment there instead
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 bg-background text-xs"
                        aria-pressed={linkDuplicate}
                        onClick={() => setLinkDuplicate(!linkDuplicate)}
                      >
                        {linkDuplicate ? 'Will be linked as related' : 'Link as related'}
                      </Button>
                    </div>
                  </div>
                )}
                {draft.context.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Context the agent used</span>
                    {draft.context.map((c) => (
                      <span key={c.ref} className="text-xs leading-snug">
                        <span className="font-mono break-all">{c.ref}</span>{' '}
                        <span className="text-muted-foreground">{c.why}</span>
                      </span>
                    ))}
                  </div>
                )}
                {related.length > 0 && (
                  <div className="flex flex-col gap-1 text-xs">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Will be linked</span>
                    <span className="font-mono">{related.join(', ')}</span>
                  </div>
                )}
                <form
                  className="mt-auto flex flex-col gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (ask.trim()) void revise(ask.trim())
                  }}
                >
                  <label htmlFor="draft-ask" className="text-xs text-muted-foreground">
                    Ask for changes
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      id="draft-ask"
                      className="h-8 bg-background text-[13px]"
                      placeholder="e.g. split it by tenant"
                      value={ask}
                      disabled={revising}
                      onChange={(e) => setAsk(e.target.value)}
                    />
                    <Button type="submit" variant="outline" size="sm" className="h-8 bg-background" disabled={revising || !ask.trim()}>
                      {revising ? <Spinner /> : 'Ask'}
                    </Button>
                  </div>
                  {revising && <span className="text-xs text-muted-foreground">Sprocket is changing the draft…</span>}
                </form>
              </aside>
            </div>
            {error && <p className="px-4 pb-2 text-xs text-destructive">{error}</p>}
            <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
              <span className="text-xs text-muted-foreground">Nothing is created in Jira until you choose</span>
              <Button variant="outline" size="sm" className="ml-auto" disabled={!!busy || revising} onClick={() => setStep('write')}>
                Back
              </Button>
              <Button variant="outline" size="sm" disabled={!!busy || revising || !summary.trim() || !extrasReady} onClick={() => void create('start')}>
                {busy === 'start' && <Spinner />}
                Create &amp; start working
              </Button>
              {workflow && (
                <Button
                  variant="outline"
                  size="sm"
                  title={`Starts ${workflow.name}, the default workflow of ${projectKey}`}
                  disabled={!!busy || revising || !summary.trim() || !extrasReady}
                  onClick={() => void create('workflow')}
                >
                  {busy === 'workflow' && <Spinner />}
                  Create &amp; hand to {workflow.name}
                </Button>
              )}
              <Button size="sm" disabled={!!busy || revising || !summary.trim() || !extrasReady} onClick={() => void create('open')}>
                {busy === 'open' && <Spinner />}
                Create in Jira
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
