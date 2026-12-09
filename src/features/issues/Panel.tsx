import { ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { usePanelOpen } from './panelStore'

/**
 * A sidebar panel: a title that folds and unfolds it, and its content, with an animation. By default the panel is
 * sized by whoever lays it out (`style`, `className`): it never gets smaller than its title, and its content
 * scrolls inside. With `inScroll` the panel is one of several in a pane that scrolls as a whole: its title sticks at
 * the top, and the content is as tall as it is.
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
  style,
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
  style?: CSSProperties
  children: ReactNode
}) {
  const { open, toggle } = usePanelOpen(id, startOpen)
  // Sized from outside, a folded panel still shows its title: that is as small as it gets
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [titleHeight, setTitleHeight] = useState(0)
  useLayoutEffect(() => {
    const title = titleRef.current
    if (!title || inScroll) return
    const measure = () => setTitleHeight(title.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(title)
    return () => observer.disconnect()
  }, [inScroll])
  return (
    <section
      data-panel={id}
      className={cn(!inScroll && 'flex flex-col', className)}
      style={{ ...(!inScroll && { minHeight: titleHeight }), ...style }}
    >
      <h2
        ref={titleRef}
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
        // Always there, so that it can be clipped while the panel is sliding shut
        <div inert={!open} className="min-h-0 flex-auto overflow-auto">
          {children}
        </div>
      )}
    </section>
  )
}
