import { useState } from 'react'
import type { IssueSummary } from '@/lib/api'

/** What the two panes show at one moment: one step of the history */
export interface Place {
  main?: IssueSummary
  side?: IssueSummary
}

/** The steps kept: the oldest are forgotten */
const MAX_STEPS = 50

const placeKey = (p: Place) => `${p.main?.key ?? ''}|${p.side?.key ?? ''}`

interface History {
  steps: Place[]
  /** The step on screen */
  at: number
  /** A step was just restored: the next change of the panes is the restoring, not a new step */
  restoring: boolean
}

/**
 * Back and Forward, like a browser's: every time what the panes show changes (a ticket opened from the list, the
 * search, a link, the tree…) it is a new step, and opening something from the middle of the history drops what was
 * ahead. `restore` puts a step back on screen; the step it leads to is not recorded again.
 */
export function useTicketHistory(current: Place, restore: (place: Place) => void) {
  const [history, setHistory] = useState<History>({ steps: [], at: -1, restoring: false })
  const [seen, setSeen] = useState('')

  // The panes changed (adjusted while rendering, so that the buttons never lag a step behind)
  const now = placeKey(current)
  if (now !== seen) {
    setSeen(now)
    if (current.main || current.side) {
      const { steps, at, restoring } = history
      if (restoring || placeKey(steps[at] ?? {}) === now) {
        // What is on screen stands for the step that was asked for (a ticket the lists may not have any more)
        const replaced = steps.map((s, i) => (i === at ? current : s))
        setHistory({ steps: replaced, at, restoring: false })
      } else {
        const next = [...steps.slice(0, at + 1), current].slice(-MAX_STEPS)
        setHistory({ steps: next, at: next.length - 1, restoring: false })
      }
    }
  }

  const go = (delta: -1 | 1) => {
    const target = history.steps[history.at + delta]
    if (!target) return
    setHistory({ ...history, at: history.at + delta, restoring: placeKey(target) !== now })
    restore(target)
  }
  return {
    canBack: history.at > 0,
    canForward: history.at < history.steps.length - 1,
    back: () => go(-1),
    forward: () => go(1),
  }
}
