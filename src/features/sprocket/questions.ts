// An agent's question to a person: Claude Code's AskUserQuestion, which Sprocket sends on as a tool ask.

export const ASK_USER = 'AskUserQuestion'

export interface AskedQuestion {
  question: string
  /** Several options can be picked */
  multiSelect: boolean
  options: { label: string; description?: string }[]
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** The questions of a tool ask, or null when it is not a question (or holds none that can be read). */
export function askedQuestions(toolName: string | null | undefined, input: unknown): AskedQuestion[] | null {
  if (toolName !== ASK_USER || !input || typeof input !== 'object') return null
  const raw = (input as { questions?: unknown }).questions
  if (!Array.isArray(raw)) return null
  const questions = raw.flatMap((q): AskedQuestion[] => {
    if (!q || typeof q !== 'object') return []
    const { question, multiSelect, options } = q as { question?: unknown; multiSelect?: unknown; options?: unknown }
    if (!text(question)) return []
    const list = (Array.isArray(options) ? options : []).flatMap((o) => {
      const label = text((o as { label?: unknown } | null)?.label)
      const description = text((o as { description?: unknown } | null)?.description)
      return label ? [{ label, ...(description ? { description } : {}) }] : []
    })
    return [{ question: text(question), multiSelect: multiSelect === true, options: list }]
  })
  return questions.length > 0 ? questions : null
}

/** What a person picked and typed, by question */
export interface Draft {
  picked: Record<string, string[]>
  typed: Record<string, string>
}

/** Pressing an option: one at a time, unless the question takes several. Picking one drops a typed answer of a single-choice question. */
export function toggle(draft: Draft, q: AskedQuestion, label: string): Draft {
  const now = draft.picked[q.question] ?? []
  const next = now.includes(label) ? now.filter((l) => l !== label) : q.multiSelect ? [...now, label] : [label]
  return {
    picked: { ...draft.picked, [q.question]: next },
    typed: q.multiSelect ? draft.typed : { ...draft.typed, [q.question]: '' },
  }
}

/** Typing an answer: on a single-choice question it replaces the option picked. */
export function type(draft: Draft, q: AskedQuestion, value: string): Draft {
  return {
    picked: q.multiSelect || !value.trim() ? draft.picked : { ...draft.picked, [q.question]: [] },
    typed: { ...draft.typed, [q.question]: value },
  }
}

/**
 * The answers to send, as Sprocket reads them: a JSON object, each question's text with its answer. Null until every
 * question has one.
 */
export function answerOf(questions: AskedQuestion[], draft: Draft): string | null {
  const answers: Record<string, string> = {}
  for (const q of questions) {
    const parts = [...(draft.picked[q.question] ?? []), text(draft.typed[q.question])].filter(Boolean)
    if (parts.length === 0) return null
    answers[q.question] = parts.join(', ')
  }
  return JSON.stringify(answers)
}
