import { getCurrentWindow } from '@tauri-apps/api/window'
import { ArrowLeft, ArrowRight, Copy, Minus, Search, Settings, Square, SquarePen, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useSession } from '@/features/auth/useSession'
import { useShell } from '@/features/main/shellStore'
import { useSettingsDialog } from '@/features/settings/settingsStore'
import { TimerNotch } from '@/features/timer/TimerNotch'
import { cn } from '@/lib/utils'

const inTauri = '__TAURI_INTERNALS__' in window

/** The logo's chevrons, still, in the spinner's colours. */
function Mark() {
  return (
    <svg aria-hidden viewBox="212 290 628 444" className="spinner-mark h-3.5 w-auto">
      <path d="M262 340 L392 512 L262 684" />
      <path d="M458 340 L588 512 L458 684" />
      <path d="M654 340 L784 512 L654 684" />
    </svg>
  )
}

function ControlButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string
  onClick: () => void
  danger?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'flex h-full w-11.5 items-center justify-center text-muted-foreground transition-colors hover:text-foreground',
        danger ? 'hover:bg-close hover:text-close-fg' : 'hover:bg-accent',
      )}
    >
      {children}
    </button>
  )
}

/**
 * The window has no native title bar (see `decorations` in tauri.conf.json): this is it. The bar drags
 * the window and maximises it on a double click (`data-tauri-drag-region`); its right end has the usual
 * three buttons, with the settings cog and a divider before them.
 */
export function TitleBar() {
  const [title, setTitle] = useState('Tracket')
  const [maximized, setMaximized] = useState(false)
  // The settings are for someone signed in
  const signedIn = !!useSession().data
  const showSettings = useSettingsDialog((s) => s.show)
  const setPalette = useShell((s) => s.setPalette)
  const setCreating = useShell((s) => s.setCreating)
  const nav = useShell((s) => s.nav)

  useEffect(() => {
    if (!inTauri) return
    const win = getCurrentWindow()
    // "Tracket Dev" in the development build, as its own config says
    win.title().then(setTitle).catch(() => {})
    const sync = () => win.isMaximized().then(setMaximized).catch(() => {})
    void sync()
    const unlisten = win.onResized(sync)
    return () => void unlisten.then((off) => off())
  }, [])

  if (!inTauri) return null
  const win = getCurrentWindow()

  return (
    <div
      data-part="titlebar"
      data-tauri-drag-region
      className="relative flex h-9 shrink-0 select-none items-center border-b bg-bar text-foreground"
    >
      <div data-tauri-drag-region className="flex items-center gap-2 pl-3.5">
        {/* Children of the drag region are not draggable unless they say so */}
        <span data-tauri-drag-region className="pointer-events-none flex items-center">
          <Mark />
        </span>
        <span data-part="brand" data-tauri-drag-region className="pointer-events-none text-xs font-medium text-muted-foreground">
          {title}
        </span>
      </div>

      {signedIn && (
        // Back and Forward, as in a browser: through the tickets opened
        <div className="ml-3 flex items-center self-stretch">
          <button
            type="button"
            onClick={nav.back}
            disabled={!nav.canBack}
            title="Back (Alt+Left)"
            aria-label="Back"
            className="flex w-8 items-center justify-center self-stretch text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
          >
            <ArrowLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={nav.forward}
            disabled={!nav.canForward}
            title="Forward (Alt+Right)"
            aria-label="Forward"
            className="flex w-8 items-center justify-center self-stretch text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
          >
            <ArrowRight className="size-4" />
          </button>
        </div>
      )}

      {signedIn && (
        // Search and New ticket, after the name; the bar's height is the window controls' and does not change.
        // New ticket is flat like the cog and the window buttons, but next to the search it goes with.
        <div className="ml-2 flex min-w-0 max-w-md flex-1 items-center gap-1 self-stretch">
          <button
            type="button"
            onClick={() => setPalette('open')}
            title="Search tickets (Ctrl K)"
            className="flex h-6 min-w-0 flex-1 items-center gap-2 rounded-md bg-muted/60 px-2.5 text-left text-xs text-muted-foreground hover:bg-accent"
          >
            <Search className="size-3.5 shrink-0" />
            <span className="truncate">Search tickets…</span>
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            title="New ticket (Ctrl N)"
            aria-label="New ticket"
            className="flex w-9 shrink-0 items-center justify-center self-stretch text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <SquarePen className="size-4" />
          </button>
        </div>
      )}

      <TimerNotch />

      <div className="relative ml-auto flex h-full">
        {signedIn && (
          <>
            <ControlButton label="Settings (Ctrl+,)" onClick={() => showSettings()}>
              <Settings className="size-4" />
            </ControlButton>
            <span aria-hidden className="my-2 w-px bg-border" />
          </>
        )}
        <ControlButton label="Minimize" onClick={() => void win.minimize()}>
          <Minus className="size-4" />
        </ControlButton>
        <ControlButton label={maximized ? 'Restore' : 'Maximize'} onClick={() => void win.toggleMaximize()}>
          {maximized ? <Copy className="size-3 -scale-x-100" /> : <Square className="size-3" />}
        </ControlButton>
        <ControlButton label="Close" danger onClick={() => void win.close()}>
          <X className="size-4" />
        </ControlButton>
      </div>
    </div>
  )
}
