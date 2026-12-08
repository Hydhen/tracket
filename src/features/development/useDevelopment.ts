import { useQuery } from '@tanstack/react-query'
import { api, type ApiError, type Development, type PullRequest } from '@/lib/api'

/**
 * Keyed by the ticket first, like its other queries, so the ticket's refresh button reloads it too. A pull request
 * changes nothing on the Jira ticket, so `updated` can't say when to look again: that is what the button is for.
 */
export function useDevelopment(issueKey: string, issueId: string) {
  return useQuery<Development, ApiError>({
    queryKey: ['development', issueKey, issueId],
    queryFn: () => api.getDevelopment(issueId),
    staleTime: 60_000,
    retry: false,
  })
}

/** Where the work on the ticket stands, from its pull requests */
export type WorkState = 'open' | 'merged' | 'declined' | 'branch' | 'none'

/**
 * Open as long as one pull request is (or is a draft); else merged when one was merged; else declined; a branch
 * with no pull request yet is only a branch.
 */
export function workState({ pullRequests, branches }: Development): WorkState {
  const states = pullRequests.map((p: PullRequest) => p.state)
  if (states.some((s) => s === 'open' || s === 'draft')) return 'open'
  if (states.includes('merged')) return 'merged'
  if (states.includes('declined')) return 'declined'
  return branches.length > 0 ? 'branch' : 'none'
}
