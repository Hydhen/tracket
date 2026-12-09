import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { usePanelOpen } from './panelStore'

/**
 * A sidebar panel: a title that folds and unfolds it, and its content. By default the open panels of a column share
 * its height: each takes what its content needs and, when they do not all fit, they shrink together and scroll
 * inside. With `inScroll` the panel is one of several in a pane that scrolls as a whole: its title sticks at the top,
 * and folding it is animated.
 */
export function Panel({
  id,
  title,
  count,
  startOpen = true,
  icon,
  aside,
  titleProps,
  inScroll = false,
  borderWhenClosed = true,
  className,
  children,
}: {
  /** Remembers whether it is open */
  id: string
  title: string
  count?: number
  startOpen?: boolean
  icon?: ReactNode
  /** Right of the title, still in the title's row */
  aside?: ReactNode
  /** Extra props for the title's row (a drop target, say) */
  titleProps?: React.HTMLAttributes<HTMLHeadingElement>
  inScroll?: boolean
  /** Folded, the title has a line under it; not when what follows draws its own (the timers' line, say) */
  borderWhenClosed?: boolean
  className?: string
  children: ReactNode
}) {
  const { open, toggle } = usePanelOpen(id, startOpen)
  return (
    <section className={cn(!inScroll && 'flex min-h-0 flex-col', !inScroll && (open ? 'shrink' : 'shrink-0'), className)}>
      <h2
        data-part="group-title"
        {...titleProps}
        className={cn(
          'flex shrink-0 items-center bg-background text-xs font-medium uppercase tracking-wide text-muted-foreground',
          (open || borderWhenClosed) && 'border-b',
          inScroll && 'sticky top-0 z-10',
          titleProps?.className,
        )}
      >
        <button
          onClick={toggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pl-3 pr-4 text-left uppercase hover:text-foreground"
        >
          <ChevronRight className={cn('size-3.5 shrink-0 transition-transform', open && 'rotate-90')} aria-hidden />
          {icon}
          <span className="truncate">
            {title}
            {count !== undefined && ` · ${count}`}
          </span>
        </button>
        {aside}
      </h2>
      {inScroll ? (
        // Folding slides the content shut: the row goes from its full height to none (the grid trick), and the
        // folded content stays out of reach of the keyboard
        <div
          className={cn(
            'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
            open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
          )}
        >
          <div inert={!open} className="min-h-0 overflow-hidden">
            {children}
          </div>
        </div>
      ) : (
        open && <div className="min-h-0 flex-auto overflow-auto">{children}</div>
      )}
    </section>
  )
}
