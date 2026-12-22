/**
 * Ctrl+R would reload the whole app, as in a browser: it is kept for refreshing the open ticket (see
 * `usePaneShortcut`), and does nothing without one. Ctrl+Shift+R reloads the app.
 */
export function takeOverReloadShortcut() {
  window.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'r') return
    e.preventDefault()
    if (e.shiftKey && !e.repeat) window.location.reload()
  })
}
