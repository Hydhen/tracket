import { Pencil, Plus } from 'lucide-react'
import { useIssues } from '@/features/issues/useIssues'
import { cn } from '@/lib/utils'
import { MAX_VIEWS, viewQueryJql, type SavedView } from './viewStore'

/** One view's chip, with how many tickets it finds (the same query as its list: opening it shows them at once) */
function ViewChip({ view, selected, onPick }: { view: SavedView; selected: boolean; onPick: () => void }) {
  const { data, isError } = useIssues(viewQueryJql(view))
  const count = isError ? '!' : data ? `${data.issues.length}${data.hasMore ? '+' : ''}` : ''
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      title={isError ? `${view.name}: Jira refused its JQL` : view.name}
      className={cn(
        'inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium',
        selected ? 'border-foreground bg-accent text-foreground' : 'hover:bg-accent',
      )}
    >
      <span className="truncate">{view.name}</span>
      <span className={cn('text-[11px]', isError ? 'text-destructive' : 'text-muted-foreground')}>{count}</span>
    </button>
  )
}

/** The sidebar's row of saved views: picking one lists what it finds; picking it again goes back to Open. */
export function MyViews({
  views,
  activeId,
  onPick,
  onNew,
}: {
  views: SavedView[]
  activeId: string | null
  onPick: (id: string | null) => void
  onNew: () => void
}) {
  return (
    <div data-part="my-views" className="flex flex-wrap items-center gap-1.5 border-b px-4 py-2">
      <span className="mr-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">My views</span>
      {views.map((v) => (
        <ViewChip key={v.id} view={v} selected={v.id === activeId} onPick={() => onPick(v.id === activeId ? null : v.id)} />
      ))}
      {views.length < MAX_VIEWS && (
        <button
          type="button"
          onClick={onNew}
          className="inline-flex h-[26px] items-center gap-1 rounded-full border border-dashed px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Plus className="size-3" />
          New view
        </button>
      )}
    </div>
  )
}

/** Under the views while one is open: its JQL, and a way to change it */
export function ViewBar({ jql, onEdit }: { jql: string; onEdit: () => void }) {
  return (
    <div className="flex items-center gap-2 border-b bg-muted px-4 py-1.5">
      <code title={jql} className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
        {jql}
      </code>
      <button
        type="button"
        onClick={onEdit}
        className="inline-flex h-[26px] shrink-0 items-center gap-1 rounded-md px-2 text-xs hover:bg-accent"
      >
        <Pencil className="size-3" />
        Edit view
      </button>
    </div>
  )
}
