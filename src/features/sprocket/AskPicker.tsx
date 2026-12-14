import type { SprocketWorkflow } from '@/lib/api'

/**
 * Which workflow gets what you write, when Sprocket has several that run requests (ask an agent, create a ticket,
 * investigate…). With one, there is nothing to pick and only its description shows.
 */
export function AskPicker({ asks, value, onChange }: { asks: SprocketWorkflow[]; value: SprocketWorkflow; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      {asks.length > 1 && (
        <select
          aria-label="Workflow that runs your request"
          value={value.id}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-full min-w-0 truncate rounded-md border bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {asks.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      )}
      {value.description && <p className="text-xs text-muted-foreground">{value.description}</p>}
    </div>
  )
}
