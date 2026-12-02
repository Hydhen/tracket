import { Pin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { usePinToggle } from './usePinToggle'

/** The pin in the ticket's top row */
export function PinButton({ issueKey }: { issueKey: string }) {
  const { pinned, toggle, label } = usePinToggle(issueKey)
  return (
    <Button
      variant="outline"
      size="icon"
      title={pinned ? 'Unpin this ticket' : 'Pin this ticket to the top of the list'}
      aria-label={label}
      aria-pressed={pinned}
      onClick={toggle}
    >
      <Pin className={cn('size-3.5', pinned && 'fill-current text-pin')} />
    </Button>
  )
}
