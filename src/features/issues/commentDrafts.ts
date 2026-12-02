import { create } from 'zustand'
import type { Mention } from './mentions'

/** What is typed in a comment box and not posted yet */
export interface CommentDraft {
  text: string
  picked: Mention[]
}

/** One box per new comment on a ticket, and one per comment being edited */
export const draftKey = (issueKey: string, commentId?: string) => `${issueKey}:${commentId ?? 'new'}`

interface DraftState {
  drafts: Record<string, CommentDraft>
  set: (key: string, draft: CommentDraft) => void
  clear: (key: string) => void
}

/**
 * Drafts live out here rather than in the box, so a box that is unmounted and mounted again (the ticket reloading
 * under it, say) gets its text back. Kept in memory only: closing the app drops them.
 */
export const useCommentDrafts = create<DraftState>()((set) => ({
  drafts: {},
  set: (key, draft) => set(({ drafts }) => ({ drafts: { ...drafts, [key]: draft } })),
  clear: (key) =>
    set(({ drafts }) => {
      if (!(key in drafts)) return { drafts }
      const { [key]: _gone, ...rest } = drafts
      return { drafts: rest }
    }),
}))
