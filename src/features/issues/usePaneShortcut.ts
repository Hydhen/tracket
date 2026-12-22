import { useEffect, useRef, type RefObject } from 'react'

const DETAIL = '[data-part="detail"]'

// The ticket pane the user last touched. The main view and the side view can both show a ticket: the shortcut
// belongs to the one in use.
let lastUsed: Element | null = null

/** Ctrl+`letter` on an open ticket: calls `onPress`, for the pane in use only (the side one when nothing was touched yet) */
export function usePaneShortcut(pane: RefObject<HTMLElement | null>, letter: string, onPress: () => void) {
  const press = useRef(onPress)
  useEffect(() => {
    press.current = onPress
  })

  useEffect(() => {
    const remember = (e: Event) => {
      const detail = (e.target as Element | null)?.closest?.(DETAIL)
      if (detail) lastUsed = detail
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== letter) return
      // A dialog is on top: the shortcut is not for what is behind it
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      const panes = document.querySelectorAll(DETAIL)
      const target = lastUsed?.isConnected ? lastUsed : panes[panes.length - 1]
      if (!target || target !== pane.current) return
      e.preventDefault()
      press.current()
    }
    document.addEventListener('pointerdown', remember, true)
    document.addEventListener('focusin', remember)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', remember, true)
      document.removeEventListener('focusin', remember)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [pane, letter])
}
