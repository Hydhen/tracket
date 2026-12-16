import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { IssueSummary } from '@/lib/api'
import { persistStorage } from '@/lib/storage'
import type { WorkProject } from './routing'

/** What a prompt template can mention about the ticket: each is replaced by its value when the prompt is made. */
export const PROMPT_PLACEHOLDERS = [
  { token: '{key}', detail: 'The ticket key, such as ABC-123' },
  { token: '{summary}', detail: 'Its summary' },
  { token: '{url}', detail: 'Its link on your Jira site' },
] as const

/** The prompt used until it is customized: enough to find the ticket, and what to do with it. */
export const DEFAULT_PROMPT_TEMPLATE = [
  'Work on Jira ticket {key}: {summary}',
  '{url}',
  '',
  'First read the ticket (description, comments, linked issues) with the Atlassian tools, summarise what it asks for, and propose a plan before changing any code.',
].join('\n')

interface PromptState {
  /** The template as typed: blank means the default one */
  template: string
  setTemplate: (template: string) => void
}

export const usePromptTemplate = create<PromptState>()(
  persist(
    (set) => ({
      template: DEFAULT_PROMPT_TEMPLATE,
      setTemplate: (template) => set({ template }),
    }),
    {
      name: 'tracket-quickstart-prompt',
      storage: persistStorage,
      version: 1,
      partialize: (s) => ({ template: s.template }),
      // Stored data edited by hand into something that isn't text falls back to the default
      merge: (persisted, current) => {
        const template = (persisted as { template?: unknown } | undefined)?.template
        return { ...current, template: typeof template === 'string' ? template : current.template }
      },
    },
  ),
)

/** The template with the ticket's values in place of its placeholders; anything else in braces is left as it is. */
export function fillPrompt(template: string, issue: IssueSummary, site: string): string {
  const values: Record<string, string> = {
    key: issue.key,
    summary: issue.summary,
    url: `${site}/browse/${issue.key}`,
  }
  // One pass: a value that itself contains a placeholder (a summary saying "{url}") is not filled again
  return (template.trim() ? template : DEFAULT_PROMPT_TEMPLATE).replace(/\{(key|summary|url)\}/g, (_, name: string) => values[name])
}

/**
 * What Claude Code's prompt box starts with: the template of the project the ticket is worked in, else the general
 * one (both set in Settings › Quick start).
 */
export function workPrompt(issue: IssueSummary, site: string, project?: Pick<WorkProject, 'prompt'>): string {
  return fillPrompt(project?.prompt?.trim() ? project.prompt : usePromptTemplate.getState().template, issue, site)
}
