import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ButtonProps = ComponentProps<typeof Button>

/**
 * A button with a menu attached: the action on the left, a caret on the right that opens `menu` below.
 * The two are one control: they share the outline and the outer corners. Without a `menu` it is just the action.
 * `open` belongs to the caller, so that it can open the menu itself; Escape and a click outside close it.
 */
export function MenuButton({
  action,
  caret,
  menu,
  open,
  onOpenChange,
  menuClassName,
}: {
  /** The action button: its props, and its content as `children` */
  action: ButtonProps
  /** The caret button: `title` and `aria-label` say what the menu is */
  caret: Pick<ButtonProps, 'title' | 'aria-label'>
  menu?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Width and the like for the menu's panel, which hangs from the right edge */
  menuClassName?: string
}) {
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && onOpenChange(false)
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && onOpenChange(false)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onOpenChange])

  if (!menu) return <Button variant="outline" size="icon" {...action} />

  return (
    <div ref={rootRef} className="relative inline-flex">
      {/*
        No border between the two buttons: a divider that stops short of the top and bottom (the caret's ::before)
        separates them, so that the outline runs unbroken around both and the buttons still read as two.
      */}
      <Button
        variant="outline"
        size="icon"
        {...action}
        className={cn('rounded-r-none border-r-0 focus-visible:z-10', action.className)}
      />
      <Button
        variant="outline"
        size="icon"
        className="relative w-5 rounded-l-none border-l-0 before:absolute before:inset-y-1.5 before:left-0 before:w-px before:bg-border dark:before:bg-input focus-visible:z-10"
        {...caret}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => onOpenChange(!open)}
      >
        <ChevronDown className="size-3" />
      </Button>
      {open && (
        <div
          role="menu"
          className={cn('absolute right-0 top-10 z-30 rounded-lg border bg-popover p-1 shadow-lg', menuClassName)}
        >
          {menu}
        </div>
      )}
    </div>
  )
}
