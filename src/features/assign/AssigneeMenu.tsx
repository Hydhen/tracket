import { ChevronDown, Search, UserMinus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Spinner } from '@/components/Spinner'
import { useSession } from '@/features/auth/useSession'
import { useTicketMoves } from '@/features/transitions/movesContext'
import type { IssueSummary, Person, User } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useFavoriteAssignees } from './favoriteAssignees'
import { useAssignableUsers } from './useAssignableUsers'

function Avatar({ person }: { person: Pick<Person, 'avatarUrl'> }) {
  return person.avatarUrl ? (
    <img src={person.avatarUrl} alt="" className="size-5 shrink-0 rounded-full" />
  ) : (
    <span className="size-5 shrink-0 rounded-full bg-muted" />
  )
}

/**
 * The assignee of a ticket, as a menu to give it to someone else: you, a favorite assignee, or anyone who can be
 * assigned in the ticket's project, found by typing. The same as dropping the ticket on "Assign to…", for one ticket.
 */
export function AssigneeMenu({ issue, person }: { issue: IssueSummary; person: Person | null | undefined }) {
  const { setAssignee } = useTicketMoves()
  const session = useSession().data
  const favorites = useFavoriteAssignees((s) => s.people)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const { searching, waiting, users, error } = useAssignableUsers([issue.projectKey], text)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false)
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const close = () => {
    setOpen(false)
    setText('')
  }
  const pick = (to: Person | null) => {
    close()
    setAssignee(issue, to)
  }

  const me: User | null = session
    ? { accountId: session.accountId, displayName: session.displayName, avatarUrl: session.avatarUrl ?? null }
    : null
  const current = person?.accountId ?? null
  // Who is offered at once: you first, then the favorites, without the one who has the ticket
  const shortcuts = [...(me ? [me] : []), ...favorites.filter((f) => f.accountId !== me?.accountId)].filter(
    (p) => p.accountId !== current,
  )

  const row = 'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'

  return (
    <div ref={rootRef} className="relative inline-block max-w-full">
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Change assignee"
        className="inline-flex max-w-full items-center gap-1.5 rounded hover:opacity-80"
      >
        {person ? (
          <>
            <Avatar person={person} />
            <span className="truncate">{person.displayName}</span>
          </>
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        )}
        <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div role="menu" className="absolute left-0 top-full z-30 mt-1 w-64 rounded-md border bg-popover p-1 shadow-md">
          <label className="mb-1 flex items-center gap-2 rounded border px-2 py-1 focus-within:border-ring">
            <Search className="size-3.5 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search a person…"
              aria-label="Search a person"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </label>

          {searching ? (
            waiting && !users ? (
              <div className="flex justify-center p-2">
                <Spinner />
              </div>
            ) : error ? (
              <p className="px-2 py-1.5 text-xs text-destructive">{error.message}</p>
            ) : users?.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">No one found who can be assigned in {issue.projectKey}.</p>
            ) : (
              <div className={cn('max-h-56 overflow-auto', waiting && 'opacity-60')}>
                {users?.map((user) => (
                  <button key={user.accountId} role="menuitem" type="button" onClick={() => pick(user)} className={row}>
                    <Avatar person={user} />
                    <span className="truncate">{user.displayName}</span>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="max-h-56 overflow-auto">
              {shortcuts.map((p) => (
                <button key={p.accountId} role="menuitem" type="button" onClick={() => pick(p)} className={row}>
                  <Avatar person={p} />
                  <span className="truncate">{p.displayName}</span>
                  {p.accountId === me?.accountId && <span className="ml-auto text-xs text-muted-foreground">me</span>}
                </button>
              ))}
              {current && (
                <button role="menuitem" type="button" onClick={() => pick(null)} className={cn(row, 'text-muted-foreground')}>
                  <UserMinus className="size-5 shrink-0 p-0.5" />
                  Unassign
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
