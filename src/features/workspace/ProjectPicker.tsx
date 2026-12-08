import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useProjects } from './repos'
import type { WorkProject } from './routing'

/**
 * Next to Start working: which project the ticket is worked on in. Automatic follows the metadata; picking a project
 * puts the ticket in it by hand, which is how a manual project gets its tickets.
 */
export function ProjectPicker({
  issueKey,
  projects,
  chosenId,
  automatic,
  open,
  onOpenChange,
}: {
  issueKey: string
  projects: WorkProject[]
  /** The project picked by hand, if any */
  chosenId: string | undefined
  /** What the metadata say when nothing is picked by hand: undefined while unknown, null when none fits */
  automatic: WorkProject | null | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const choose = useProjects((s) => s.choose)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && onOpenChange(false)
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && onOpenChange(false)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onOpenChange])

  const pick = (id: string | null) => {
    choose(issueKey, id)
    onOpenChange(false)
  }
  const chosen = projects.find((p) => p.id === chosenId)
  const item = 'flex min-h-10 w-full items-start gap-2 rounded px-2 py-1.5 text-left hover:bg-accent'

  return (
    <div ref={rootRef} className="relative">
      <Button
        variant="outline"
        size="icon"
        className="w-5"
        title={chosen ? `Worked on in ${chosen.name} (picked by hand)` : 'Which project this ticket is worked on in'}
        aria-label="Project of this ticket"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => onOpenChange(!open)}
      >
        <ChevronDown className="size-3" />
      </Button>
      {open && (
        <div role="menu" data-part="project-picker" className="absolute right-0 top-10 z-30 w-72 rounded-lg border bg-popover p-1 shadow-lg">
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
      )}
    </div>
  )
}
