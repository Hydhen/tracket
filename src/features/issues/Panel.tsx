import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { usePanelOpen } from './panelStore'

/**
 * A sidebar panel: a title that folds and unfolds it, and its content. The open panels of a column share its
 * height: each takes what its content needs and, when they do not all fit, they shrink together and scroll inside.
 */
export function Panel({
  id,
  title,
  count,
  startOpen = true,
  icon,
  aside,
  titleProps,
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
  className?: string
  children: ReactNode
}) {
  const { open, toggle } = usePanelOpen(id, startOpen)
  return (
    <section className={cn('flex min-h-0 flex-col', open ? 'shrink' : 'shrink-0', className)}>
      <h2
        data-part="group-title"
        {...titleProps}
        className={cn(
          'flex shrink-0 items-center border-b bg-background text-xs font-medium uppercase tracking-wide text-muted-foreground',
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
      {open && <div className="min-h-0 overflow-auto">{children}</div>}
    </section>
  )
}
