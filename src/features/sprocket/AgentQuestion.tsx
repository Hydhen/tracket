import { Check } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { answerOf, toggle, type, type AskedQuestion, type Draft } from './questions'

/**
 * An agent's questions, each with its options to press and a line for another answer. Send gives the answers to the
 * agent; it is off until every question has one.
 */
export function AgentQuestion({ questions, pending, onSend }: { questions: AskedQuestion[]; pending: boolean; onSend: (answer: string) => void }) {
  const [draft, setDraft] = useState<Draft>({ picked: {}, typed: {} })
  const answer = answerOf(questions, draft)

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (answer && !pending) onSend(answer)
      }}
    >
      {questions.map((q) => {
        const picked = draft.picked[q.question] ?? []
        const described = q.options.filter((o) => o.description)
        return (
          <fieldset key={q.question} className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-[13px]">
              {q.question}
              {q.multiSelect && <span className="text-muted-foreground"> (several can apply)</span>}
            </legend>
            {q.options.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((o) => {
                  const on = picked.includes(o.label)
                  return (
                    <Button
                      key={o.label}
                      type="button"
                      size="sm"
                      variant={on ? 'default' : 'outline'}
                      aria-pressed={on}
                      title={o.description}
                      onClick={() => setDraft((d) => toggle(d, q, o.label))}
                    >
                      {on && <Check aria-hidden className="size-3.5" />}
                      {o.label}
                    </Button>
                  )
                })}
              </div>
            )}
            {described.length > 0 && (
              <ul className="flex flex-col text-xs text-muted-foreground">
                {described.map((o) => (
                  <li key={o.label}>
                    <span className="font-medium">{o.label}</span>: {o.description}
                  </li>
                ))}
              </ul>
            )}
            <Input
              aria-label={`Another answer to: ${q.question}`}
              placeholder={q.options.length > 0 ? 'Or another answer' : 'Your answer'}
              value={draft.typed[q.question] ?? ''}
              onChange={(e) => setDraft((d) => type(d, q, e.target.value))}
            />
          </fieldset>
        )
      })}
      <div>
        <Button type="submit" size="sm" disabled={!answer || pending}>
          {questions.length > 1 ? 'Send answers' : 'Send answer'}
        </Button>
      </div>
    </form>
  )
}
