import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, type IssueSummary } from '@/lib/api'
import { usePins } from './pinStore'

/**
 * The pinned tickets found in `list`, in the order they were pinned in. A ticket that `list` holds twice shows as its
 * first copy: callers put the freshest source first.
 */
export function pinnedIn(keys: string[], list: IssueSummary[]): IssueSummary[] {
  const byKey = new Map<string, IssueSummary>()
  for (const issue of list) if (!byKey.has(issue.key)) byKey.set(issue.key, issue)
  return keys.flatMap((k) => byKey.get(k) ?? [])
}

/**
 * Every pinned ticket, also those not in `known` (assigned to someone else, or closed): those are asked from Jira. A
 * ticket that can't be found any more (deleted, no access) is left out.
 */
export function usePinnedIssues(known: IssueSummary[], enabled: boolean) {
  const keys = usePins((s) => s.keys)
  const knownKeys = new Set(known.map((i) => i.key))
  const missing = keys.filter((k) => !knownKeys.has(k)).sort()
  const fetched = useQuery({
    queryKey: ['issues', 'pinned', missing.join(',')],
    queryFn: async () => {
      try {
        return await api.searchIssues(`key in (${missing.join(', ')})`, missing.length)
      } catch {
        // Jira refuses the whole search when one key no longer exists: ask for each one on its own
        const found = await Promise.allSettled(missing.map((k) => api.searchIssues(`key = ${k}`, 1)))
        const issues = found.flatMap((r) => (r.status === 'fulfilled' ? r.value.issues : []))
        return { issues, hasMore: false }
      }
    },
    enabled: enabled && missing.length > 0,
    refetchInterval: 90_000,
    placeholderData: keepPreviousData,
    retry: false,
  })
  // The lists are kept up to date (and patched the moment a ticket moves): what was fetched only fills in for the
  // tickets they don't hold. Without this, a copy kept from before the ticket joined a list (the previous result stays
  // shown while a new one loads) would hide its current status.
  return { keys, issues: pinnedIn(keys, [...known, ...(fetched.data?.issues ?? [])]) }
}
