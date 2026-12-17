import { emptyDraft, fieldProblem, type Draft } from '@/features/bulk/edits'
import { FieldEditor } from '@/features/bulk/fieldEditors'
import type { CreateExtras } from '@/lib/api'
import type { ExtraDrafts } from './extraChanges'

/**
 * The fields Jira's create screen requires for the project and type, beyond the dialog's own: a custom field such as
 * a team. Which ones depends on the Jira site, so they are read from it.
 */
export function ExtraFields({
  extras,
  drafts,
  projectKey,
  me,
  onDraft,
}: {
  extras: CreateExtras
  drafts: ExtraDrafts
  projectKey: string
  me: { accountId: string; displayName: string }
  onDraft: (key: string, patch: Partial<Draft>) => void
}) {
  if (extras.required.length === 0 && extras.unsupported.length === 0) return null
  return (
    <div className="flex flex-col gap-3.5">
      {extras.required.map((field) => {
        const draft = drafts[field.key] ?? emptyDraft
        return (
          <div key={field.key} className="flex flex-col gap-1.5">
            <label htmlFor={`bulk-${field.key}`} className="text-[13px] font-medium">
              {field.name} <span className="font-normal text-muted-foreground">· required by Jira</span>
            </label>
            <FieldEditor
              field={field}
              draft={draft}
              problem={fieldProblem(field, draft, [])}
              autoFocus={false}
              required
              projectKeys={[projectKey]}
              me={me}
              onDraft={(patch) => onDraft(field.key, patch)}
            />
          </div>
        )
      })}
      {extras.unsupported.length > 0 && (
        <p className="text-xs text-destructive">
          Jira also asks for {extras.unsupported.join(', ')}, which Tracket can't fill in yet: it will probably refuse
          the ticket.
        </p>
      )}
    </div>
  )
}
