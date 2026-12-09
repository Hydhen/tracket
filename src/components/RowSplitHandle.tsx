import type { KeyboardEvent, PointerEvent } from 'react'
import { cn } from '@/lib/utils'

/**
 * The divider between two panes one above the other: drag it (`onStart`, then `onMove` with the pointer's height, then
 * `onEnd`), move it with the arrow keys (`onNudge`: 1 to grow the lower pane, -1 to shrink it), or double-click it to
 * start over (`onReset`). When it is not `enabled` it is only a line.
 */
export function RowSplitHandle({
  enabled,
  onStart,
  onMove,
  onEnd,
  onNudge,
  onReset,
}: {
  enabled: boolean
  onStart: (clientY: number) => void
  onMove: (clientY: number) => void
  onEnd: () => void
  onNudge: (direction: 1 | -1) => void
  onReset: () => void
}) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) onMove(e.clientY)
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    onNudge(e.key === 'ArrowUp' ? 1 : -1)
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
        onStart(e.clientY)
      }}
      onPointerMove={move}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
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
