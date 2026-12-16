import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { persistStorage } from '@/lib/storage'
import { MAX_CONDITIONS, PROJECT_FIELD, sameWhen, type Condition, type WorkProject } from './routing'

export const PROJECT_KEY = /^[A-Z][A-Z0-9_]*$/
const FIELD_KEY = /^[A-Za-z0-9_]+$/
const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/

interface ProjectsState {
  projects: WorkProject[]
  /** The project picked by hand on a ticket, by ticket key: it wins over the metadata */
  chosen: Record<string, string>
  /**
   * Adds a project, replacing the one identified by the same metadata (a manual one: the one in the same folder
   * with the same name)
   */
  link: (project: Omit<WorkProject, 'id'>) => void
  unlink: (id: string) => void
  /** Sets the prompt for Claude Code of a project; blank goes back to the general prompt */
  setPrompt: (id: string, prompt: string) => void
  /** Puts the ticket in a project by hand; null goes back to what its metadata say */
  choose: (key: string, projectId: string | null) => void
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

const jiraProject = (key: string): Condition => ({ field: PROJECT_FIELD, name: 'Jira project', value: key })

function sanitize(raw: unknown): WorkProject[] {
  if (!Array.isArray(raw)) return []
  const projects: WorkProject[] = []
  for (const item of raw as Partial<WorkProject>[]) {
    if (!item || !isText(item.id) || !isText(item.path)) continue
    const when = (Array.isArray(item.when) ? item.when : [])
      .filter((c): c is Condition => !!c && FIELD_KEY.test(c.field ?? '') && isText(c.value))
      .slice(0, MAX_CONDITIONS)
      .map((c) => ({ field: c.field, name: isText(c.name) ? c.name : c.field, value: c.value.trim() }))
    const manual = item.manual === true
    // Without metadata nothing says which tickets belong to it, unless they are put in it by hand
    if (when.length === 0 && !manual) continue
    projects.push({
      id: item.id,
      name: isText(item.name) ? item.name.trim() : (when[0]?.value ?? item.path),
      when: manual ? [] : when,
      ...(manual ? { manual } : {}),
      path: item.path,
      ...(isText(item.prompt) ? { prompt: item.prompt } : {}),
    })
  }
  return projects
}

export const useProjects = create<ProjectsState>()(
  persist(
    (set) => ({
      projects: [],
      chosen: {},
      link: (project) =>
        set((s) => ({
          projects: [
            ...s.projects.filter((p) =>
              project.manual
                ? !(p.manual && p.path === project.path && p.name === project.name)
                : p.manual || !sameWhen(p.when, project.when),
            ),
            { ...project, id: crypto.randomUUID() },
          ],
        })),
      // Its tickets go back to what their metadata say
      unlink: (id) =>
        set((s) => ({
          projects: s.projects.filter((p) => p.id !== id),
          chosen: Object.fromEntries(Object.entries(s.chosen).filter(([, p]) => p !== id)),
        })),
      setPrompt: (id, prompt) =>
        set((s) => ({
          projects: s.projects.map((p) => {
            if (p.id !== id) return p
            const { prompt: _old, ...rest } = p
            return prompt.trim() ? { ...rest, prompt } : rest
          }),
        })),
      choose: (key, projectId) =>
        set((s) => {
          const chosen = { ...s.chosen }
          if (projectId) chosen[key] = projectId
          else delete chosen[key]
          return { chosen }
        }),
    }),
    {
      name: 'tracket-repos',
      storage: persistStorage,
      version: 4,
      partialize: (s) => ({ projects: s.projects, chosen: s.chosen }),
      // Before, a Jira project (and later also up to 2 fields) was linked to a repository: it is now
      // a project identified by metadata, the Jira project being one of them
      migrate: (persisted, version) => {
        const old = persisted as {
          repos?: Record<string, unknown>
          rules?: { project?: string; when?: Condition[]; path?: string }[]
        }
        if (version <= 1) {
          return {
            projects: Object.entries(old.repos ?? {}).map(([key, path]) => ({
              id: crypto.randomUUID(),
              name: key,
              when: [jiraProject(key)],
              path: String(path),
            })),
          }
        }
        if (version === 2) {
          return {
            projects: (old.rules ?? []).map((rule) => {
              const when = Array.isArray(rule.when) ? rule.when : []
              return {
                id: crypto.randomUUID(),
                name: when[0]?.value ?? rule.project ?? '',
                // Two fields already identify it: the Jira project can't be added to them
                when: when.length < MAX_CONDITIONS ? [jiraProject(rule.project ?? ''), ...when] : when,
                path: String(rule.path),
              }
            }),
          }
        }
        // Version 3 had no manual projects nor tickets put in a project by hand: it reads as it is
        return persisted as { projects: WorkProject[] }
      },
      // Keep only well-formed entries, in case the stored data was edited by hand
      merge: (persisted, current) => {
        const p = persisted as { projects?: unknown; chosen?: unknown } | undefined
        const projects = sanitize(p?.projects)
        const ids = new Set(projects.map((x) => x.id))
        const chosen = Object.fromEntries(
          Object.entries(p?.chosen && typeof p.chosen === 'object' ? (p.chosen as Record<string, unknown>) : {}).filter(
            (e): e is [string, string] => ISSUE_KEY.test(e[0]) && typeof e[1] === 'string' && ids.has(e[1]),
          ),
        )
        return { ...current, projects, chosen }
      },
    },
  ),
)
