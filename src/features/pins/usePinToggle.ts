import { useTicketMoves } from '@/features/transitions/movesContext'
import { MAX_PINS, usePins } from './pinStore'

/** Pins or unpins the ticket, saying so in the toast with Undo. */
export function usePinToggle(key: string) {
  const pinned = usePins((s) => s.keys.includes(key))
  const { notify } = useTicketMoves()
  const toggle = () => {
    const { keys, toggle: flip, restore } = usePins.getState()
    if (!pinned && keys.length >= MAX_PINS) {
      notify(`You can pin up to ${MAX_PINS} tickets. Unpin one first.`)
      return
    }
    flip(key)
    notify(`${pinned ? 'Unpinned' : 'Pinned'} ${key}`, () => restore(keys))
  }
  return { pinned, toggle, label: `${pinned ? 'Unpin' : 'Pin'} ${key}` }
}
