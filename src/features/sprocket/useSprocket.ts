import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { api, type ApiError, type IssueSummary, type SprocketRun, type SprocketSession, type SprocketTicket, type SprocketWorkflow } from '@/lib/api'
import { persistStorage } from '@/lib/storage'

/** The connection to Sprocket, checked with it every minute (it may be closed, or opened since). */
export function useSprocketSession() {
  return useQuery<SprocketSession | null, ApiError>({
    queryKey: ['sprocket-session'],
    queryFn: api.sprocketSession,
    refetchInterval: 60_000,
    staleTime: 30_000,
  })
}

type Toggle = 'section' | 'button' | 'tab' | 'notify' | 'draft'

interface SprocketPrefs {
  /** The run, its stages and approvals, under the ticket's fields */
  section: boolean
  /** The Agents button next to Start working */
  button: boolean
  /** The Agents panel in the sidebar: your tickets an agent works on */
  tab: boolean
  /** A Windows notification when an agent needs you (an approval) or a run fails */
  notify: boolean
  /** "Draft with Sprocket" in the New ticket dialog */
  draft: boolean
  /** The agent type that drafts new tickets */
  draftAgent: string
  /** The workflow pre-selected for a Jira project's tickets, by project key: when their repository has none */
  defaults: Record<string, string>
  /** The workflow pre-selected for the tickets of a repository (a Quick start project), by its id */
  repoDefaults: Record<string, string>
  set: (prefs: Partial<Record<Toggle, boolean>>) => void
  setDefault: (project: string, workflow: string | null) => void
  setRepoDefault: (repo: string, workflow: string | null) => void
  setDraftAgent: (agent: string) => void
}

export const useSprocketPrefs = create<SprocketPrefs>()(
  persist(
    (set) => ({
      section: true,
      button: true,
      tab: true,
      notify: true,
      draft: true,
      draftAgent: 'planner',
      defaults: {},
      repoDefaults: {},
      set: (prefs) => set(prefs),
      setRepoDefault: (repo, workflow) =>
        set((s) => {
          const repoDefaults = { ...s.repoDefaults }
          if (workflow) repoDefaults[repo] = workflow
          else delete repoDefaults[repo]
          return { repoDefaults }
        }),
      setDraftAgent: (draftAgent) => set({ draftAgent: draftAgent.trim() }),
      setDefault: (project, workflow) =>
        set((s) => {
          const defaults = { ...s.defaults }
          if (workflow) defaults[project] = workflow
          else delete defaults[project]
          return { defaults }
        }),
    }),
    {
      name: 'tracket-sprocket',
      storage: persistStorage,
      version: 1,
      partialize: ({ section, button, tab, notify, draft, draftAgent, defaults, repoDefaults }) => ({
        section,
        button,
        tab,
        notify,
        draft,
        draftAgent,
        defaults,
        repoDefaults,
      }),
    },
  ),
)

/** Signed in, and Sprocket answers: only then do the Agents parts show. */
export function useSprocketReady() {
  const session = useSprocketSession().data
  return !!session?.reachable
}

/** The workflows Sprocket offers in Tracket, those that run requests ("Ask an agent") included. */
export function useSprocketWorkflows(enabled: boolean) {
  return useQuery<SprocketWorkflow[], ApiError>({
    queryKey: ['sprocket-workflows'],
    queryFn: api.sprocketWorkflows,
    enabled,
    staleTime: 60_000,
  })
}

/** Sprocket's general workflow for requests: the one "Ask an agent" proposes first */
const GENERAL_ASK = 'ask-an-agent'

/**
 * The workflows to start as they are, and those "Ask an agent" starts with what you write: `asks`, the general
 * one first, and `ask`, the one proposed until you pick another.
 */
export function splitWorkflows(workflows: SprocketWorkflow[] | undefined) {
  const list = workflows ?? []
  const requests = list.filter((w) => w.forRequests)
  const asks = [...requests.filter((w) => w.id === GENERAL_ASK), ...requests.filter((w) => w.id !== GENERAL_ASK)]
  return { plain: list.filter((w) => !w.forRequests), asks, ask: asks.at(0) }
}

/** The project's default workflow, while Sprocket still offers it. */
/**
 * The default workflow for a ticket, while Sprocket still offers it: its repository's (a Quick start project, when the
 * ticket has one with a default), else its Jira project's.
 */
export function defaultWorkflow(
  workflows: SprocketWorkflow[] | undefined,
  prefs: Pick<SprocketPrefs, 'defaults' | 'repoDefaults'>,
  project: string,
  repo?: string,
) {
  const offered = (id: string | undefined) => (id ? (workflows ?? []).find((w) => w.id === id && !w.forRequests) : undefined)
  return offered(repo ? prefs.repoDefaults[repo] : undefined) ?? offered(prefs.defaults[project])
}

/** What `defaultWorkflow` reads */
export const useDefaultsPrefs = () => {
  const defaults = useSprocketPrefs((s) => s.defaults)
  const repoDefaults = useSprocketPrefs((s) => s.repoDefaults)
  return { defaults, repoDefaults }
}

const active = (run: SprocketRun) => run.state === 'running' || run.state === 'waiting'

/** The ticket's runs: every few seconds while one is going, rarely otherwise. */
export function useTicketRuns(key: string, enabled: boolean) {
  return useQuery<SprocketRun[], ApiError>({
    queryKey: ['sprocket-runs', key],
    queryFn: () => api.sprocketRuns(key),
    enabled,
    refetchInterval: (query) => {
      const runs = query.state.data ?? []
      // A decision held for undo is applied within seconds: look more often until it has been
      if (runs.some((r) => r.approvals.some((a) => a.held))) return 1_500
      return runs.some(active) ? 4_000 : 60_000
    },
  })
}

/**
 * Every ticket's latest run, in a few words, for the rows, the Agents panel, the drag targets and the notifications:
 * one query for the whole app, asked only while signed in to a Sprocket that answers.
 */
export function useSprocketTickets() {
  const ready = useSprocketReady()
  const query = useQuery<SprocketTicket[], ApiError>({
    queryKey: ['sprocket-tickets'],
    queryFn: api.sprocketTickets,
    enabled: ready,
    refetchInterval: (q) => ((q.state.data ?? []).some((t) => t.state === 'running' || t.state === 'waiting') ? 8_000 : 30_000),
    retry: false,
  })
  // Sprocket stopped answering: its last answer is no longer true, and the connection is checked again now rather
  // than at the next minute, so every Agents part goes away together
  const queryClient = useQueryClient()
  const failed = ready && query.isError
  useEffect(() => {
    if (failed) void queryClient.invalidateQueries({ queryKey: ['sprocket-session'] })
  }, [failed, queryClient])
  const byKey = new Map<string, SprocketTicket>()
  if (ready && !failed) for (const t of query.data ?? []) byKey.set(t.ticketKey, t)
  return { byKey, loaded: ready && query.isSuccess }
}

export type AgentTone = 'lit' | 'run' | 'fail'

/**
 * What a ticket's row says about its latest run; null once it is over (passed or cancelled). A run that waits for
 * you, failed, or was interrupted needs you: those light the Agents panel's dot.
 */
export function agentStatus(t: SprocketTicket | undefined): { label: string; tone: AgentTone; needsYou: boolean } | null {
  switch (t?.state) {
    case 'waiting':
      return { label: 'Needs you', tone: 'lit', needsYou: true }
    case 'running':
      return { label: 'Agent running', tone: 'run', needsYou: false }
    case 'failed':
      return { label: 'Run failed', tone: 'fail', needsYou: true }
    case 'interrupted':
      return { label: 'Run interrupted', tone: 'lit', needsYou: true }
    default:
      return null
  }
}

export const TONE_COLOR: Record<AgentTone, string> = { lit: 'var(--sp-lit)', run: 'var(--sp-run)', fail: 'var(--sp-fail)' }

/** Whether the Agents panel shows: signed in to Sprocket, and not turned off in Settings › Sprocket. */
export function useAgentsTabShown() {
  const ready = useSprocketReady()
  const tab = useSprocketPrefs((s) => s.tab)
  return ready && tab
}

/**
 * The tickets the Agents panel lists: those whose latest run is going or needs you. The panel's dot comes from the
 * same list, so it never lights for a ticket the tab doesn't show.
 */
export function useAgentsTickets(issues: IssueSummary[]) {
  const { byKey } = useSprocketTickets()
  const listed = issues.filter((i) => agentStatus(byKey.get(i.key)))
  const needsYou = listed.some((i) => agentStatus(byKey.get(i.key))?.needsYou)
  return { listed, needsYou }
}

/** A comment a Sprocket action posted: it ends with "Posted by Sprocket · <workflow> #<n>" (the dash may be lost). */
export const isFromSprocket = (html: string | null | undefined) => !!html && /Posted by Sprocket\b/.test(html)
