import type { IssueSummary } from '@/lib/api'

/** What Sprocket's agent proposes for a new ticket; nothing is created until the person says so */
export interface Draft {
  title: string
  /** One of the project's type names, or null to keep the person's choice */
  type: string | null
  typeWhy: string
  priority: string | null
  priorityWhy: string
  labels: string[]
  labelsWhy: string
  /** Jira wiki markup */
  description: string
  subtasks: string[]
  /** One of the candidate tickets it was shown, when it looks like the same work */
  duplicate: { key: string; match: number; why: string } | null
  /** What it used: tickets, files */
  context: { ref: string; why: string }[]
}

/** When the project's create screen doesn't say */
export const DEFAULT_PRIORITIES = ['Highest', 'High', 'Medium', 'Low', 'Lowest']
const MAX_SUBTASKS = 5

/** Words of the note worth searching Jira for: the longest ones, without JQL's special characters */
function keywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3)
  return [...new Set(words)].sort((a, b) => b.length - a.length).slice(0, 5)
}

/** Open tickets of the project whose text shares words with the note: the agent says if one is the same work */
export function similarJql(projectKey: string, note: string): string | null {
  const words = keywords(note)
  if (words.length === 0) return null
  // One clause per word: several words in one `text ~` must all be there, which a short note rarely matches
  const any = words.map((w) => `text ~ "${w}"`).join(' OR ')
  return `project = "${projectKey}" AND statusCategory != Done AND (${any}) ORDER BY updated DESC`
}

const line = (i: Pick<IssueSummary, 'key' | 'summary'> & { status?: { name: string } }) =>
  `- ${i.key}: ${i.summary}${i.status ? ` (${i.status.name})` : ''}`

/** What the agent is told, and asked */
export function draftQuestion({
  note,
  projectKey,
  projectName,
  types,
  priorities,
  related,
  candidates,
}: {
  note: string
  projectKey: string
  projectName: string
  /** The project's ticket types it can pick from */
  types: string[]
  /** The priorities the project's tickets can have */
  priorities: string[]
  related: Pick<IssueSummary, 'key' | 'summary'>[]
  candidates: IssueSummary[]
}): { context: string; question: string } {
  const context = [
    `A person is creating a ticket in the Jira project ${projectKey} (${projectName}). This repository is the project's code.`,
    `Ticket types of the project: ${types.join(', ')}.`,
    related.length ? `Tickets the person linked as related:\n${related.map(line).join('\n')}` : '',
    candidates.length
      ? `Open tickets of the project that share words with the note (possible duplicates):\n${candidates.map(line).join('\n')}`
      : 'No open ticket of the project shares words with the note.',
    `What the person wrote:\n"""\n${note.trim()}\n"""`,
  ]
    .filter(Boolean)
    .join('\n\n')

  const question = `Draft the Jira ticket from what the person wrote. Read the code where it helps you be precise (file names, settings); change nothing.

Answer with one JSON object only, in a \`\`\`json block, with exactly these keys:
- "title": one line, at most 100 characters, saying the outcome (not "Fix stuff").
- "type": one of the project's ticket types listed above, or null.
- "typeWhy": a few words on why.
- "priority": one of ${priorities.map((p) => `"${p}"`).join(', ')}, or null when nothing says.
- "priorityWhy": a few words on why.
- "labels": 0 to 3 single-word labels.
- "labelsWhy": a few words on why.
- "description": Jira wiki markup with the sections "h3. Context", "h3. What to do" (with "* " bullets) and "h3. Acceptance criteria" (with "* " bullets). Short and concrete; nothing invented: write [TO CONFIRM] where a fact is missing.
- "subtasks": 0 to ${MAX_SUBTASKS} short imperative titles, only when the work splits naturally.
- "duplicate": null, or {"key": one of the possible duplicates listed above, "match": 0 to 100, "why": one sentence} when it is the same work.
- "context": what you used, as [{"ref": a ticket key or a file path, "why": a few words}].`
  return { context, question }
}

const text = (v: unknown, max = 4000) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const nullable = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** The draft in the agent's answer: its ```json block, else its first {…}. Null when there is none, or no title. */
export function parseDraft(answer: string, candidateKeys: string[], priorities: string[]): Draft | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(answer)?.[1]
  const start = answer.indexOf('{')
  const end = answer.lastIndexOf('}')
  const raw = fenced ?? (start >= 0 && end > start ? answer.slice(start, end + 1) : null)
  if (!raw) return null
  let o: Record<string, unknown>
  try {
    o = JSON.parse(raw)
  } catch {
    return null
  }
  if (!o || typeof o !== 'object') return null
  const title = text(o.title, 255).split('\n')[0]
  if (!title) return null
  const dup = o.duplicate as Record<string, unknown> | null | undefined
  const dupKey = dup && typeof dup.key === 'string' ? dup.key.trim().toUpperCase() : ''
  return {
    title,
    type: nullable(o.type),
    typeWhy: text(o.typeWhy, 200),
    priority: priorities.find((p) => p.toLowerCase() === String(o.priority ?? '').toLowerCase()) ?? null,
    priorityWhy: text(o.priorityWhy, 200),
    labels: (Array.isArray(o.labels) ? o.labels : [])
      .filter((l): l is string => typeof l === 'string')
      .map((l) => l.trim().replace(/\s+/g, '-'))
      .filter(Boolean)
      .slice(0, 3),
    labelsWhy: text(o.labelsWhy, 200),
    description: text(o.description, 20_000),
    subtasks: (Array.isArray(o.subtasks) ? o.subtasks : [])
      .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
      .map((s) => s.trim().split('\n')[0].slice(0, 255))
      .slice(0, MAX_SUBTASKS),
    // Only a ticket it was shown: it can't make one up
    duplicate:
      dup && candidateKeys.includes(dupKey)
        ? { key: dupKey, match: Math.max(0, Math.min(100, Math.round(Number(dup.match) || 0))), why: text(dup.why, 300) }
        : null,
    context: (Array.isArray(o.context) ? o.context : [])
      .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
      .map((c) => ({ ref: text(c.ref, 200), why: text(c.why, 200) }))
      .filter((c) => c.ref)
      .slice(0, 8),
  }
}
