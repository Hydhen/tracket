import { ArrowRightLeft, CircleCheck, Cog, FilePlus, Info, ListChecks, LogOut, PanelTop, Palette, Rocket, UserRoundCheck, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Spinner } from '@/components/Spinner'
import { Button } from '@/components/ui/button'
import { AssigneeSettings } from '@/features/assign/AssigneeSettings'
import { NewTicketSettings } from '@/features/create/NewTicketSettings'
import { useLogout } from '@/features/auth/useSession'
import { BulkEditSettings } from '@/features/bulk/BulkEditSettings'
import { elapsedOf, useNow, useTimers } from '@/features/timer/timerStore'
import { AboutSettings } from '@/features/update/AboutSettings'
import { QuickStartSettings } from '@/features/workspace/QuickStartSettings'
import { SprocketSettings } from '@/features/sprocket/SprocketSettings'
import { useSprocketPrefs, useSprocketSession } from '@/features/sprocket/useSprocket'
import type { Session } from '@/lib/api'
import { cn } from '@/lib/utils'
import { ResolveDefaultsSettings } from '@/features/transitions/ResolveDefaultsSettings'
import { StatusRulesSettings } from '@/features/transitions/StatusRulesSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { TicketDetailsSettings } from './TicketDetailsSettings'

type Category = 'appearance' | 'details' | 'bulk' | 'resolve' | 'rules' | 'assignees' | 'newticket' | 'quickstart' | 'sprocket' | 'account' | 'about'

const CATEGORIES: { id: Category; label: string; icon: LucideIcon }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'details', label: 'Ticket details', icon: PanelTop },
  { id: 'bulk', label: 'Bulk edit', icon: ListChecks },
  { id: 'resolve', label: 'Resolve defaults', icon: CircleCheck },
  { id: 'rules', label: 'Status rules', icon: ArrowRightLeft },
  { id: 'assignees', label: 'Favorite assignees', icon: UserRoundCheck },
  { id: 'newticket', label: 'New ticket', icon: FilePlus },
  { id: 'quickstart', label: 'Quick start', icon: Rocket },
  { id: 'sprocket', label: 'Sprocket', icon: Cog },
  { id: 'account', label: 'Account', icon: LogOut },
  { id: 'about', label: 'About', icon: Info },
]

function AccountSettings({ session }: { session: Session }) {
  const logout = useLogout()
  const [confirming, setConfirming] = useState(false)
  const timers = useTimers((s) => s.timers)
  // Time that was never posted as a worklog is lost with the rest
  const now = useNow(false)
  const unposted = Object.values(timers).filter((t) => elapsedOf(t, now) > 0).length
  return (
    <div>
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Account</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Signed in as {session.displayName} ({session.email}) to {session.site.replace('https://', '')}. Signing out erases
        everything Tracket keeps on this computer.
      </p>
      <Button variant="outline" size="sm" className="mt-3" disabled={logout.isPending} onClick={() => setConfirming(true)}>
        {logout.isPending ? <Spinner /> : <LogOut className="size-3.5" />}
        Sign out
      </Button>
      {logout.isError && <p className="mt-2 text-xs text-destructive">{logout.error.message}</p>}

      <h3 className="mt-8 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Your data on this computer
      </h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Your Jira API token is in the system keychain. It never reaches the interface, and is only sent to your Jira site.</li>
        <li>
          Timers, your settings and the folders linked to your projects are stored by the app on this computer. They hold
          ticket keys and field choices, never ticket titles or descriptions.
        </li>
        <li>
          Tracket talks to your Jira site only, and to Sprocket once you sign in to it. There is no analytics and no other
          server.
        </li>
        <li>
          When you start working with herdr, the ticket key, title and link are sent to Claude Code as its first message.
        </li>
        <li>
          When you start a Sprocket workflow, the ticket key, title, link and worktree folder are sent to Sprocket, with
          what you wrote when you ask an agent. Tracket asks Sprocket for your tickets' agent states every half minute.
          Signing out also removes the Sprocket connection.
        </li>
        <li>
          With Draft with Sprocket, what you write for a new ticket, its project, the tickets you link and similar open
          tickets (key, title, status) are sent to Sprocket with the project's repository folder.
        </li>
      </ul>

      {confirming && (
        <ConfirmDialog
          title="Sign out and erase local data?"
          confirmLabel="Sign out and erase"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            logout.mutate()
          }}
        >
          <p>The API token, your settings, linked folders and timers are removed from this computer.</p>
          {unposted > 0 && (
            <p className="font-medium text-foreground">
              {unposted === 1 ? '1 timer has' : `${unposted} timers have`} time that was not posted as a worklog: it will be
              lost.
            </p>
          )}
        </ConfirmDialog>
      )}
    </div>
  )
}

/**
 * The settings, in categories listed on the left. `linkProject` is a Jira project key whose tickets
 * have no project to start working in yet: it opens on Quick start, ready to add one for it.
 */
export function SettingsDialog({
  onClose,
  linkProject,
  session,
}: {
  onClose: () => void
  linkProject?: string
  session: Session
}) {
  const [category, setCategory] = useState<Category>(linkProject ? 'quickstart' : CATEGORIES[0].id)
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({})

  // Sprocket is no longer new once it has been looked at in the settings, or connected to
  const sprocketSeen = useSprocketPrefs((s) => s.seen)
  const markSprocketSeen = useSprocketPrefs((s) => s.markSeen)
  const sprocketConnected = !!useSprocketSession().data
  useEffect(() => {
    if (category === 'sprocket' || sprocketConnected) markSprocketSeen()
  }, [category, sprocketConnected, markSprocketSeen])

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // Up/Down move between categories, like any vertical list of tabs
  const onTabKeyDown = (e: KeyboardEvent, at: number) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = CATEGORIES[(at + step + CATEGORIES.length) % CATEGORIES.length]
    setCategory(next.id)
    tabs.current[next.id]?.focus()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[8vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border bg-background text-foreground shadow-xl"
      >
        <div className="flex items-center border-b px-4 py-3">
          <h2 id="settings-title" className="text-sm font-semibold">
            Settings
          </h2>
          <Button variant="ghost" size="icon-xs" className="ml-auto" aria-label="Close settings" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="flex w-48 shrink-0 flex-col border-r bg-muted/30">
            <div
              role="tablist"
              aria-orientation="vertical"
              aria-label="Settings categories"
              className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-auto p-2"
            >
              {CATEGORIES.map(({ id, label, icon: CategoryIcon }, at) => (
                <button
                  key={id}
                  ref={(el) => {
                    tabs.current[id] = el
                  }}
                  role="tab"
                  id={`settings-tab-${id}`}
                  aria-selected={category === id}
                  aria-controls="settings-panel"
                  tabIndex={category === id ? 0 : -1}
                  onClick={() => setCategory(id)}
                  onKeyDown={(e) => onTabKeyDown(e, at)}
                  className={cn(
                    'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                    category === id ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-accent/60',
                  )}
                >
                  <CategoryIcon className="size-4 shrink-0" />
                  {label}
                  {id === 'sprocket' && !sprocketSeen && <span className="ml-auto text-[10px] font-semibold uppercase text-(--sp-accent)">New</span>}
                </button>
              ))}
            </div>

            {/* Who is signed in: a click goes to the account */}
            <button
              onClick={() => setCategory('account')}
              title="Account"
              className="flex items-center gap-2 border-t px-3 py-3 text-left outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {session.avatarUrl && <img src={session.avatarUrl} alt="" className="size-7 shrink-0 rounded-full" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm">{session.displayName}</span>
                <span className="block truncate text-xs text-muted-foreground">{session.site.replace('https://', '')}</span>
              </span>
            </button>
          </div>

          <div
            role="tabpanel"
            id="settings-panel"
            aria-labelledby={`settings-tab-${category}`}
            className="min-w-0 flex-1 overflow-auto px-6 py-5"
          >
            {category === 'appearance' && <AppearanceSettings />}
            {category === 'details' && <TicketDetailsSettings />}
            {category === 'bulk' && <BulkEditSettings />}
            {category === 'resolve' && <ResolveDefaultsSettings />}
            {category === 'rules' && <StatusRulesSettings />}
            {category === 'assignees' && <AssigneeSettings />}
            {category === 'newticket' && <NewTicketSettings />}
            {category === 'quickstart' && <QuickStartSettings initialProject={linkProject} />}
            {category === 'sprocket' && <SprocketSettings />}
            {category === 'account' && <AccountSettings session={session} />}
            {category === 'about' && <AboutSettings />}
          </div>
        </div>
      </div>
    </div>
  )
}
