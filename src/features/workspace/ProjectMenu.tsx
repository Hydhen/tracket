import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useProjects } from './repos'
import type { WorkProject } from './routing'

/**
 * The menu of Start working's caret: which project the ticket is worked on in. Automatic follows the metadata; picking a project
 * puts the ticket in it by hand, which is how a manual project gets its tickets.
 */
export function ProjectMenu({
  issueKey,
  projects,
  chosenId,
  automatic,
  onDone,
}: {
  issueKey: string
  projects: WorkProject[]
  /** The project picked by hand, if any */
  chosenId: string | undefined
  /** What the metadata say when nothing is picked by hand: undefined while unknown, null when none fits */
  automatic: WorkProject | null | undefined
  /** Called once a project is picked, to close the menu */
  onDone: () => void
}) {
  const choose = useProjects((s) => s.choose)
  const pick = (id: string | null) => {
    choose(issueKey, id)
    onDone()
  }
  const chosen = projects.find((p) => p.id === chosenId)
  const item = 'flex min-h-10 w-full items-start gap-2 rounded px-2 py-1.5 text-left hover:bg-accent'

  return (
    <div data-part="project-picker">
      <div className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        Work on {issueKey} in
      </div>
      <button type="button" role="menuitemradio" aria-checked={!chosen} onClick={() => pick(null)} className={item}>
        <Check className={cn('mt-0.5 size-3.5 shrink-0', chosen && 'invisible')} />
        <span className="flex min-w-0 flex-col">
          <span className="text-[13px] font-medium">Automatic</span>
          <span className="text-xs text-muted-foreground">
            {chosen
              ? 'The project its metadata say'
              : automatic
                ? `${automatic.name}, from its metadata`
                : automatic === null
                  ? 'No project has its metadata'
                  : 'From its metadata'}
          </span>
        </span>
      </button>
      <div className="my-1 border-t" />
      {projects.map((p) => (
        <button
          key={p.id}
          type="button"
          role="menuitemradio"
          aria-checked={p.id === chosenId}
          onClick={() => pick(p.id)}
          className={item}
        >
          <Check className={cn('mt-0.5 size-3.5 shrink-0', p.id !== chosenId && 'invisible')} />
          <span className="flex min-w-0 flex-col">
            <span className="text-[13px] font-medium">
              {p.name}
              {p.manual && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">manual</span>}
            </span>
            <span className="truncate text-xs text-muted-foreground" title={p.path}>
              {p.path}
            </span>
          </span>
        </button>
      ))}
    </div>
  )
}
