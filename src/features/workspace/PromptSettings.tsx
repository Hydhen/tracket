import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DEFAULT_PROMPT_TEMPLATE, PROMPT_PLACEHOLDERS, usePromptTemplate } from './prompt'

/** A prompt template to edit, with the placeholders it can use and a button to go back to what it falls back to. */
export function PromptEditor({
  value,
  onChange,
  label,
  placeholder,
  resetLabel,
  resetDisabled,
  onReset,
}: {
  value: string
  onChange: (value: string) => void
  label: string
  /** Shown while it is empty: what is used then */
  placeholder: string
  resetLabel: string
  resetDisabled: boolean
  onReset: () => void
}) {
  return (
    <div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        rows={6}
        spellCheck={false}
        placeholder={placeholder}
        className="w-full resize-y rounded-md border bg-background px-2 py-1.5 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      />

      <div className="mt-2 flex items-start justify-between gap-3">
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {PROMPT_PLACEHOLDERS.map((p) => (
            <li key={p.token}>
              <code className="rounded bg-muted px-1 py-0.5 text-foreground">{p.token}</code> {p.detail}
            </li>
          ))}
        </ul>
        <Button variant="outline" size="sm" disabled={resetDisabled} onClick={onReset}>
          <RotateCcw className="size-3.5" />
          {resetLabel}
        </Button>
      </div>
    </div>
  )
}

/** The prompt Claude Code starts with when working on a ticket, for every project that has none of its own. */
export function PromptSettings() {
  const { template, setTemplate } = usePromptTemplate()

  return (
    <div>
      <h4 className="text-sm font-semibold">Prompt for Claude Code</h4>
      <p className="mt-1 mb-2 text-sm text-muted-foreground">
        What Claude Code is asked when you start working on a ticket. A project can have a prompt of its own, set in
        the list below. Leave this one empty to use the default prompt.
      </p>
      <PromptEditor
        value={template}
        onChange={setTemplate}
        label="Prompt for Claude Code"
        placeholder={DEFAULT_PROMPT_TEMPLATE}
        resetLabel="Reset to default"
        resetDisabled={template === DEFAULT_PROMPT_TEMPLATE}
        onReset={() => setTemplate(DEFAULT_PROMPT_TEMPLATE)}
      />
    </div>
  )
}
