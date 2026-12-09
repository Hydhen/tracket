import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { cn } from '@/lib/utils'

/**
 * The divider between two panes one above the other, the lower one sized as a share of `container`: drag it, move it
 * with the arrow keys, or double-click it to start over. When it is not `enabled` it is only a line.
 */
export function RowSplitHandle({
  enabled,
  container,
  onShare,
  onNudge,
  onReset,
  onDragging,
}: {
  enabled: boolean
  /** The box holding both panes */
  container: RefObject<HTMLElement | null>
  /** The lower pane's share of the container, in percent, as dragged to */
  onShare: (percent: number) => void
  /** Arrow keys: a step, in percent, the lower pane grows by (or shrinks, below zero) */
  onNudge: (percent: number) => void
  onReset: () => void
  onDragging: (dragging: boolean) => void
}) {
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const box = container.current?.getBoundingClientRect()
    if (!box || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    onShare(((box.bottom - e.clientY) / box.height) * 100)
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    onNudge(e.key === 'ArrowUp' ? 5 : -5)
  }
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      tabIndex={enabled ? 0 : -1}
      title={enabled ? 'Drag to resize, double-click to even out' : undefined}
      onPointerDown={(e) => {
        if (!enabled) return
        e.currentTarget.setPointerCapture(e.pointerId)
        onDragging(true)
      }}
      onPointerMove={drag}
      onPointerUp={() => onDragging(false)}
      onPointerCancel={() => onDragging(false)}
      onDoubleClick={() => enabled && onReset()}
      onKeyDown={enabled ? key : undefined}
      className={cn(
        'relative h-px shrink-0 bg-border outline-hidden focus-visible:ring-1 focus-visible:ring-ring',
        // A taller target than the line itself
        enabled && 'cursor-row-resize touch-none after:absolute after:inset-x-0 after:-top-1 after:h-2',
      )}
    >
      {enabled && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-1.5 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted-foreground/40" />
      )}
    </div>
  )
}
