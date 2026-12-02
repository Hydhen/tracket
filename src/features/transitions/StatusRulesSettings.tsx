import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { useStatusRules } from './statusRules'

/** Settings › Status rules: what moving a ticket does besides changing its status. */
export function StatusRulesSettings() {
  const rules = useStatusRules()
  const [name, setName] = useState('')
  // Your site's statuses, in its language, offered as you type
  const statuses = useQuery({ queryKey: ['statuses'], queryFn: api.listStatuses, staleTime: 10 * 60_000 })
  const unknown = statuses.data
    ? rules.statuses.filter((s) => !statuses.data.some((x) => x.name.toLowerCase() === s.toLowerCase()))
    : []

  const add = (e: FormEvent) => {
    e.preventDefault()
    rules.addStatus(name)
    setName('')
  }

  return (
    <div>
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Status rules</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        What happens when you move a ticket, from its status menu, a drag or the board.
      </p>

      <label className="mt-4 flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          className="mt-0.5 size-4"
          checked={rules.assignOnMove}
          onChange={(e) => rules.set({ assignOnMove: e.target.checked })}
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm">Assign me when I move a ticket to one of these statuses</span>
          <span className="text-xs text-muted-foreground">
            The status menu says so before you pick, and Undo in the toast gives the ticket back.
          </span>
        </span>
      </label>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-6.5">
        {rules.statuses.map((s) => (
          <span key={s} className="inline-flex h-7 items-center gap-1 rounded-full border pl-2.5 pr-1 text-xs font-medium uppercase">
            {s}
            <button
              type="button"
              onClick={() => rules.removeStatus(s)}
              aria-label={`Remove ${s}`}
              title={`Remove ${s}`}
              className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <form onSubmit={add} className="flex items-center gap-1.5">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Status name"
            list="status-rule-names"
            aria-label="Status to add"
            className="h-7 w-36 text-xs"
          />
          <Button type="submit" variant="outline" size="sm" className="h-7" disabled={!name.trim()}>
            Add
          </Button>
          <datalist id="status-rule-names">
            {(statuses.data ?? []).map((s) => (
              <option key={s.name} value={s.name} />
            ))}
          </datalist>
        </form>
      </div>
      {unknown.length > 0 && (
        <p className="mt-2 pl-6.5 text-xs text-destructive">
          No status of your Jira is called {unknown.join(', ')}: add the one your workflows use.
        </p>
      )}
      {rules.assignOnMove && rules.statuses.length === 0 && (
        <p className="mt-2 pl-6.5 text-xs text-muted-foreground">No status yet: nothing is assigned.</p>
      )}

      <label className="mt-4 flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          className="mt-0.5 size-4"
          checked={rules.takeFromOthers}
          disabled={!rules.assignOnMove}
          onChange={(e) => rules.set({ takeFromOthers: e.target.checked })}
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm">Also take it from whoever has it</span>
          <span className="text-xs text-muted-foreground">
            Off: only unassigned tickets are assigned to you.
          </span>
        </span>
      </label>
    </div>
  )
}
