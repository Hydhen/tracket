import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { RowSplitHandle } from '@/components/RowSplitHandle'
import { usePanelOpen } from '@/features/issues/panelStore'
import { cn } from '@/lib/utils'

type Id = 'tickets' | 'agents' | 'timers'

/** What a panel is given to be laid out by the stack */
export interface Slot {
  className: string
  style: CSSProperties
}

/** The least height a pane keeps while a divider is moved: a title and a row or so */
const MIN_HEIGHT = 56

/**
 * The sidebar's column: the tickets, then the Agents panel (when there is one) and the Timers panel, folded until
 * opened. The tickets and the open panels share the height, evenly to start with. A divider above each open panel
 * moves it against the open pane above, and double-clicking it evens the two out again. A panel slides between its
 * title's height and its share; the folded ones are only a title.
 */
export function SidebarStack({
  tickets,
  agents,
  timers,
}: {
  tickets: ReactNode
  /** Not given when the person has no agents */
  agents?: (slot: Slot) => ReactNode
  timers: (slot: Slot) => ReactNode
}) {
  const agentsOpen = usePanelOpen('agents', false).open && !!agents
  const timersOpen = usePanelOpen('timers', false).open
  const isOpen: Record<Id, boolean> = { tickets: true, agents: agentsOpen, timers: timersOpen }
  const order: Id[] = agents ? ['tickets', 'agents', 'timers'] : ['tickets', 'timers']

  // What each one weighs when the open ones share the height
  const [weights, setWeights] = useState<Record<Id, number>>({ tickets: 1, agents: 1, timers: 1 })
  // Not while a divider is dragged, which must keep up with the pointer
  const [dragging, setDragging] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ above: Id; below: Id; y: number; heights: [number, number] } | null>(null)

  const heightOf = (id: Id) => box.current?.querySelector(`[data-panel="${id}"]`)?.getBoundingClientRect().height ?? 0
  // The divider above `below` moves it against the nearest open pane above it
  const aboveOf = (below: Id): Id => [...order.slice(0, order.indexOf(below))].reverse().find((id) => isOpen[id]) ?? 'tickets'

  const start = (below: Id, y: number) => {
    const above = aboveOf(below)
    drag.current = { above, below, y, heights: [heightOf(above), heightOf(below)] }
    setDragging(true)
  }
  // The pair keeps its weight; it is split like the heights are
  const moveTo = (y: number) => {
    const d = drag.current
    if (!d) return
    const [ha, hb] = d.heights
    const total = ha + hb
    const above = Math.min(total - MIN_HEIGHT, Math.max(MIN_HEIGHT, ha + (y - d.y)))
    setWeights((w) => {
      const weight = w[d.above] + w[d.below]
      return { ...w, [d.above]: (weight * above) / total, [d.below]: (weight * (total - above)) / total }
    })
  }
  const end = () => {
    drag.current = null
    setDragging(false)
  }
  const nudge = (below: Id, direction: 1 | -1) => {
    start(below, 0)
    const d = drag.current
    if (d) moveTo(-direction * (d.heights[0] + d.heights[1]) * 0.05)
    end()
  }
  const reset = (below: Id) => {
    const above = aboveOf(below)
    setWeights((w) => ({ ...w, [above]: (w[above] + w[below]) / 2, [below]: (w[above] + w[below]) / 2 }))
  }

  const slot = (id: Id): Slot => ({
    className: cn(
      'shrink',
      !dragging && 'transition-[flex-grow,flex-basis] duration-200 ease-out motion-reduce:transition-none',
    ),
    style: { flex: isOpen[id] ? `${weights[id]} 1 0px` : '0 0 0px' },
  })

  const divider = (below: Id) => (
    <RowSplitHandle
      enabled={isOpen[below]}
      onStart={(y) => start(below, y)}
      onMove={moveTo}
      onEnd={end}
      onNudge={(direction) => nudge(below, direction)}
      onReset={() => reset(below)}
    />
  )

  return (
    <div ref={box} className="flex min-h-0 flex-1 flex-col">
      <div
        data-panel="tickets"
        className={cn('flex min-h-0 flex-col', !dragging && 'transition-[flex-grow] duration-200 ease-out motion-reduce:transition-none')}
        style={{ flex: `${weights.tickets} 1 0px` }}
      >
        {tickets}
      </div>
      {agents && (
        <>
          {divider('agents')}
          {agents(slot('agents'))}
        </>
      )}
      {divider('timers')}
      {timers(slot('timers'))}
    </div>
  )
}
