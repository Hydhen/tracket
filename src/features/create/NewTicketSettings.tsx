import { useQueries } from '@tanstack/react-query'
import { FieldDefaultsEditor } from '@/features/bulk/FieldDefaultsEditor'
import { useCreateDefaults } from '@/features/bulk/defaultFields'
import { onePerProject, useIssues, viewJql } from '@/features/issues/useIssues'
import { api, type EditField } from '@/lib/api'

/** Every field once, with the options of all its copies (a list can offer other options in another project). */
function mergedFields(lists: EditField[][]): EditField[] {
  const merged = new Map<string, EditField>()
  for (const field of lists.flat()) {
    const known = merged.get(field.key)
    if (!known) merged.set(field.key, field)
    else if (field.choices.length > 0) {
      const extra = field.choices.filter((c) => !known.choices.some((k) => k.id === c.id))
      if (extra.length > 0) merged.set(field.key, { ...known, choices: [...known.choices, ...extra] })
    }
  }
  return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * The values New ticket starts with for the fields Jira's create screen requires, such as a custom team field. Which
 * fields these are depends on the project and the type of ticket, so they are read from the create screens of your open
 * tickets' projects (the same questions the dialog asks, so they are already answered when it was opened).
 */
export function NewTicketSettings() {
  const issues = useIssues(viewJql('open'))
  const sample = onePerProject(issues.data?.issues ?? [])
  const projectKeys = sample.map((i) => i.projectKey)

  const types = useQueries({
    queries: projectKeys.map((projectKey) => ({
      queryKey: ['create-types', projectKey],
      queryFn: () => api.getCreateTypes(projectKey),
      staleTime: 10 * 60_000,
    })),
  })
  const screens = projectKeys.flatMap((projectKey, i) =>
    (types[i]?.data ?? []).filter((t) => !t.subtask).map((t) => ({ projectKey, typeId: t.id })),
  )
  const extras = useQueries({
    queries: screens.map(({ projectKey, typeId }) => ({
      queryKey: ['create-extras', projectKey, typeId],
      queryFn: () => api.getCreateExtras(projectKey, typeId),
      staleTime: 10 * 60_000,
    })),
  })

  const loading = issues.isPending || types.some((q) => q.isPending) || extras.some((q) => q.isPending)
  const catalog = mergedFields(extras.flatMap((q) => (q.data ? [q.data.required] : [])))

  return (
    <FieldDefaultsEditor
      title="New ticket"
      intro="Some projects insist on fields New ticket has no input of its own for, such as a custom team list. They appear in the dialog when Jira's create screen requires them; the value set here is already filled in, and you can still change it. A field that isn't required by the project's screen is skipped, and so is a value the field doesn't offer there."
      noneMessage="None: you pick a value each time Jira asks for the field."
      useDefaults={useCreateDefaults}
      catalog={catalog}
      loading={loading}
      loadingMessage="Reading the create screens of your projects…"
      emptyMessage={
        sample.length === 0
          ? 'No open ticket to find your projects from.'
          : 'None of your projects requires a field that New ticket lacks. If one does, it shows up here.'
      }
      projectKeys={projectKeys}
    />
  )
}
