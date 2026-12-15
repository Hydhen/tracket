import { openUrl } from '@tauri-apps/plugin-opener'
import { useQueryClient } from '@tanstack/react-query'
import { useContext, useEffect, useMemo, useRef, type MouseEvent } from 'react'
import { TicketActionsContext } from '@/features/issues/ticketActions'
import { useMediaViewer } from '@/features/media/useMediaViewer'
import { api } from '@/lib/api'
import { prepareJiraHtml, type AttachmentRef } from '@/lib/html'
import { cn } from '@/lib/utils'

function settle(img: HTMLImageElement) {
  const wrap = img.closest<HTMLElement>('.jira-img-wrap')
  if (wrap) wrap.dataset.state = img.naturalWidth > 0 ? 'loaded' : 'error'
}

/** A video that can't be played shows a link to open it instead */
function failVideo(video: HTMLVideoElement) {
  video.closest<HTMLElement>('.jira-video-wrap')?.setAttribute('data-state', 'error')
}

/**
 * Renders Jira-rendered HTML (sanitized). Links open in the system browser; a picture or a video opens full size in
 * the viewer, to zoom into and to play in full screen. A link to a ticket that shows its address is a tag (see
 * `prepareJiraHtml`): for a ticket of the person's site it gets the ticket's status once Jira has told it, and a click
 * opens the ticket in the side view (Ctrl+click: in the browser).
 */
export function JiraHtml({
  html,
  site,
  attachments,
  className,
}: {
  html: string
  site: string
  /** The files attached to the ticket: they say what a picture or a video embedded in the text is */
  attachments?: AttachmentRef[]
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const prepared = useMemo(() => prepareJiraHtml(html, site, attachments), [html, site, attachments])
  const queryClient = useQueryClient()
  const { openInSide } = useContext(TicketActionsContext)

  // The status of the tickets the text links to, in their tags (the same query as opening one by its key: cached)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    let current = true
    for (const tag of root.querySelectorAll<HTMLElement>('a.jira-ticket[data-own]')) {
      const key = tag.dataset.ticket
      if (!key) continue
      const jql = `key = "${key}"`
      queryClient
        .fetchQuery({ queryKey: ['search', jql], queryFn: () => api.searchIssues(jql, 1), staleTime: 60_000 })
        .then(({ issues }) => {
          const issue = issues[0]
          if (!current || !issue || tag.querySelector('.jira-ticket-status')) return
          const status = document.createElement('span')
          status.className = 'jira-ticket-status'
          status.dataset.part = 'chip'
          status.dataset.category = issue.status.category
          status.textContent = issue.status.name
          tag.append(status)
          tag.title = `${issue.key} · ${issue.summary}`
        })
        // Not readable (no access, offline…): the tag stays the key
        .catch(() => undefined)
    }
    return () => {
      current = false
    }
  }, [prepared, queryClient])

  // Image load/error events don't bubble, so listen in the capture phase
  useEffect(() => {
    const root = ref.current
    if (!root) return
    // Cached images may already be done before we start listening
    for (const img of root.querySelectorAll('img')) if (img.complete) settle(img)
    const onDone = (e: Event) => {
      if (e.target instanceof HTMLImageElement) settle(e.target)
      else if (e.target instanceof HTMLVideoElement && e.type === 'error') failVideo(e.target)
    }
    root.addEventListener('load', onDone, true)
    root.addEventListener('error', onDone, true)
    return () => {
      root.removeEventListener('load', onDone, true)
      root.removeEventListener('error', onDone, true)
    }
  }, [prepared])

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement

    const expand = target.closest('.jira-expand')
    if (expand) {
      e.preventDefault()
      const video = expand.parentElement?.querySelector('video')
      if (video) {
        video.pause()
        useMediaViewer.getState().open({
          kind: 'video',
          src: video.currentSrc || video.src,
          title: video.title,
          startAt: video.currentTime,
        })
      }
      return
    }

    // A picture, even one that links to the attachment, is looked at here rather than in the browser
    const image = target.closest<HTMLImageElement>('.jira-img-wrap[data-state="loaded"] img')
    if (image) {
      e.preventDefault()
      const full = image.dataset.full
      useMediaViewer.getState().open({
        kind: 'image',
        src: full ?? image.currentSrc ?? image.src,
        fallback: full ? image.currentSrc || image.src : undefined,
        title: image.alt || undefined,
      })
      return
    }

    const anchor = target.closest('a')
    if (!anchor) return
    e.preventDefault()
    const ticket = anchor.matches('a.jira-ticket[data-own]') ? anchor.getAttribute('data-ticket') : null
    if (ticket && !e.ctrlKey && !e.metaKey) return openInSide(ticket)
    const href = anchor.getAttribute('href')
    if (href && /^https?:/i.test(href)) openUrl(href)
  }

  return (
    <div
      ref={ref}
      className={cn(
        'jira-html prose prose-sm max-w-none dark:prose-invert prose-p:my-2 prose-pre:my-2',
        className,
      )}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: prepared }}
    />
  )
}
