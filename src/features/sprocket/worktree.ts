import { useQuery, type QueryClient } from '@tanstack/react-query'
import { useProjects } from '@/features/workspace/repos'
import { fieldsUsed, PROJECT_FIELD, resolveProject, type WorkProject } from '@/features/workspace/routing'
import { api, ApiError, type IssueSummary } from '@/lib/api'

/** The metadata that say which project a ticket belongs to: the same cache entry as the ticket view's. */
export const routingValuesQuery = (issue: IssueSummary, fields: string[]) => ({
  queryKey: ['routing-values', issue.key, issue.updated, fields.join(',')],
  queryFn: () => api.getFieldValues(issue.key, fields),
  staleTime: 60_000,
})

/** The project (repository) the ticket is worked in: picked by hand, else what its metadata say. */
export async function ticketProject(queryClient: QueryClient, issue: IssueSummary): Promise<WorkProject | undefined> {
  const { projects, chosen } = useProjects.getState()
  const chosenId = chosen[issue.key]
  const picked = chosenId ? projects.find((p) => p.id === chosenId) : undefined
  if (picked) return picked
  const fields = fieldsUsed(projects)
  const values = fields.length > 0 ? await queryClient.fetchQuery(routingValuesQuery(issue, fields)) : {}
  return resolveProject(projects, undefined, { ...values, [PROJECT_FIELD]: [issue.projectKey] })
}

/** The same, for a component: undefined while the metadata are read, or when no project fits */
export function useTicketProject(issue: IssueSummary): WorkProject | undefined {
  const projects = useProjects((s) => s.projects)
  const chosenId = useProjects((s) => s.chosen[issue.key])
  const picked = chosenId ? projects.find((p) => p.id === chosenId) : undefined
  const fields = picked ? [] : fieldsUsed(projects)
  const values = useQuery({ ...routingValuesQuery(issue, fields), enabled: fields.length > 0 })
  if (picked) return picked
  if (fields.length > 0 && !values.data) return undefined
  return resolveProject(projects, undefined, { ...(values.data ?? {}), [PROJECT_FIELD]: [issue.projectKey] })
}

/**
 * The ticket's worktree, made as Start working makes it, for Sprocket's agents to work in. A plain function, so a
 * drop on several tickets can make each one's. Throws when no project fits the ticket or something is in the way.
 */
export async function ticketWorktree(queryClient: QueryClient, issue: IssueSummary): Promise<string> {
  const project = await ticketProject(queryClient, issue)
  if (!project) {
    throw new ApiError(
      'unexpected',
      'No project in Settings › Quick start has the metadata of this ticket. Pick one on the ticket, next to Start working.',
    )
  }
  const outcome = await api.createWorktree(project.path, issue.key)
  if (outcome.status === 'conflict') {
    throw new ApiError('unexpected', "Something is in the way of the ticket's worktree: use Start working once to sort it out.")
  }
  return outcome.worktree.folder
}
