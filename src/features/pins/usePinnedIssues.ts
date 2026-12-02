import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, type IssueSummary } from '@/lib/api'
import { usePins } from './pinStore'

/** The pinned tickets found in `list`, in the order they were pinned in. */
export function pinnedIn(keys: string[], list: IssueSummary[]): IssueSummary[] {
  const byKey = new Map(list.map((i) => [i.key, i]))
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
  return { keys, issues: pinnedIn(keys, [...known, ...(fetched.data?.issues ?? [])]) }
}
