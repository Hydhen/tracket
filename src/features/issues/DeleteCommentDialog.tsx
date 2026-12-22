import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { api, type ApiError } from '@/lib/api'
import { draftKey, useCommentDrafts } from './commentDrafts'

/** Asks before deleting a comment, which can't be undone. Stays open if Jira refuses, to say why. */
export function DeleteCommentDialog({
  issueKey,
  commentId,
  onClose,
}: {
  issueKey: string
  commentId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const remove = useMutation<void, ApiError>({
    mutationFn: async () => {
      await api.deleteComment(issueKey, commentId)
      useCommentDrafts.getState().clear(draftKey(issueKey, commentId))
      // Wait for the comments to refresh, so it is gone when the dialog closes
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['issue', issueKey] }),
        queryClient.invalidateQueries({ queryKey: ['issues'] }),
      ])
    },
    onSuccess: onClose,
  })

  return (
    <ConfirmDialog
      title="Delete this comment?"
      confirmLabel={remove.isPending ? 'Deleting…' : 'Delete'}
      busy={remove.isPending}
      onConfirm={() => remove.mutate()}
      onCancel={onClose}
    >
      <p>It is removed from {issueKey} for everyone. This can't be undone.</p>
      {remove.error && <p className="text-destructive">{remove.error.message}</p>}
    </ConfirmDialog>
  )
}
