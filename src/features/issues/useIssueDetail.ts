import { useQuery } from '@tanstack/react-query'
import { api, type ApiError, type IssueDetail } from '@/lib/api'

/**
 * `updated` is part of the key so the content reloads when the issue changes in Jira. The previous content stays
 * on screen while it does: dropping it would unmount the comment box and lose what is being typed in it.
 */
export function useIssueDetail(key: string, updated: string) {
  return useQuery<IssueDetail, ApiError>({
    queryKey: ['issue', key, updated],
    queryFn: () => api.getIssue(key),
    staleTime: 5 * 60_000,
    // Only from the same ticket: another one's content must not show under this one's title
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === key ? previous : undefined),
  })
}
