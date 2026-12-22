import DOMPurify from 'dompurify'

// The `jira://` scheme is served by the Rust side with the stored credentials.
// WebView2 on Windows exposes custom schemes as http://<scheme>.localhost.
const MEDIA_BASE = /Windows/i.test(navigator.userAgent) ? 'http://jira.localhost' : 'jira://localhost'

/** A path of the Jira site, as the webview loads it through the authenticated proxy. */
export const mediaUrl = (path: string) => `${MEDIA_BASE}${path}`

/** Where the files attached to a ticket are served from. */
const ATTACHMENT_PATH = /^\/(secure\/attachment\/|rest\/api\/\d+\/attachment\/content\/|download\/attachments?\/)/i
const VIDEO_NAME = /\.(mp4|m4v|webm|ogv|mov)(?![a-z0-9])/i

const EXPAND_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>'

/** The icon of a pull request (lucide's `git-pull-request`) */
const PULL_REQUEST_ICON =
  '<svg class="jira-pr-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12"/></svg>'

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** What is known of a file attached to the ticket: enough to tell a video from a picture and to load it */
export interface AttachmentRef {
  id: string
  filename: string
  mimeType: string
}

const ATTACHMENT_ID = /\/(?:attachment|thumbnail)\/(?:(?:content|thumbnail)\/)?(\d+)(?:[/?]|$)/

/** The content of an attachment, as the webview loads it. */
const contentUrl = (id: string) => mediaUrl(`/rest/api/3/attachment/content/${id}`)

/**
 * The attachment a picture of the page stands for. Jira renders a file embedded in a description in several ways (its
 * content, a thumbnail, a link only the media service can follow…), so the id in the address is tried first, then the
 * file's name, which Jira also writes on it.
 */
function attachmentFor(img: Element, attachments: AttachmentRef[], site: string, siteOrigin: string) {
  if (attachments.length === 0) return undefined
  const src = img.getAttribute('src')
  if (src) {
    try {
      const url = new URL(src, site)
      const id = url.origin === siteOrigin ? ATTACHMENT_ID.exec(url.pathname)?.[1] : undefined
      const found = id ? attachments.find((a) => a.id === id) : undefined
      if (found) return found
    } catch {
      // not an address: the name may still say
    }
  }
  for (const name of [img.getAttribute('data-attachment-name'), img.getAttribute('alt')]) {
    // Jira keeps every upload of a name: the newest is the last
    const same = name ? attachments.filter((a) => a.filename === name) : []
    if (same.length > 0) return same[same.length - 1]
  }
  return undefined
}

/** What a link to a video attached to the ticket points at, or null when the link isn't one. */
function videoOf(a: Element, site: string, siteOrigin: string) {
  let url: URL
  try {
    url = new URL(a.getAttribute('href') ?? '', site)
  } catch {
    return null
  }
  const id = a.getAttribute('file-preview-id')
  const declared = a.getAttribute('file-preview-type') === 'video'
  const onSite = url.origin === siteOrigin && ATTACHMENT_PATH.test(url.pathname)
  const name = a.getAttribute('file-preview-title') || a.getAttribute('title') || ''
  if (!declared && !(onSite && VIDEO_NAME.test(`${decoded(url.pathname)} ${name}`))) return null

  // Always through the plain content address, whatever address Jira wrote: its `?stream=true` makes Jira send the
  // bytes itself rather than redirect to its media service, and the player waits on that until it gives up
  const attachmentId = id && /^\d+$/.test(id) ? id : onSite ? ATTACHMENT_ID.exec(url.pathname)?.[1] : undefined
  const src = attachmentId ? contentUrl(attachmentId) : onSite ? mediaUrl(url.pathname) : null
  if (!src) return null
  const filename = name.split(' attached to ')[0] || decoded(url.pathname.split('/').pop() ?? '') || 'video'
  return { src, href: url.href, filename }
}

/** A player for a video of the ticket, with a button to expand it and, if it can't be played, a link to open it. */
function videoBlock({ src, href, filename }: { src: string; href: string; filename: string }) {
  const wrap = document.createElement('span')
  wrap.className = 'jira-video-wrap'
  wrap.dataset.state = 'ok'

  const video = document.createElement('video')
  video.setAttribute('controls', '')
  video.setAttribute('preload', 'metadata')
  video.setAttribute('playsinline', '')
  video.setAttribute('src', src)
  video.setAttribute('title', filename)

  const expand = document.createElement('button')
  expand.type = 'button'
  expand.className = 'jira-expand'
  expand.title = 'Expand (zoom, full screen)'
  expand.setAttribute('aria-label', `Expand ${filename}`)
  expand.innerHTML = EXPAND_ICON

  const fallback = document.createElement('a')
  fallback.className = 'jira-video-fallback'
  fallback.setAttribute('href', href)
  fallback.textContent = `${filename} can't be played here: open it`

  wrap.append(video, expand, fallback)
  return wrap
}

/**
 * Jira embeds an attached video as a plugin (`<object type="video/mp4" data="/rest/api/3/attachment/content/…">` with
 * an `<embed>` inside), which the sanitizer removes. Each becomes a link to the video, marked as one, which the rest
 * of the preparation turns into a player.
 */
function embedsToLinks(html: string, attachments: AttachmentRef[]): string {
  if (!/<(object|embed)/i.test(html)) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')

  const videoAddress = (el: Element) =>
    el.getAttribute('data') ??
    el.getAttribute('src') ??
    el.querySelector('param[name="src"], param[name="data"]')?.getAttribute('value') ??
    el.querySelector('embed[src]')?.getAttribute('src') ??
    null

  // Objects first: the embed inside one is part of it
  for (const el of doc.querySelectorAll('object, embed')) {
    if (el.closest('object') && el.tagName === 'EMBED') continue
    const type = el.getAttribute('type') ?? el.querySelector('embed[type]')?.getAttribute('type') ?? ''
    const address = videoAddress(el)
    if (!type.startsWith('video/') || !address) continue

    const id = /\/attachment\/content\/(\d+)/.exec(address)?.[1]
    const name = attachments.find((a) => a.id === id)?.filename ?? 'video'
    const link = doc.createElement('a')
    link.setAttribute('href', address)
    link.setAttribute('file-preview-type', 'video')
    if (id) link.setAttribute('file-preview-id', id)
    link.setAttribute('file-preview-title', name)
    link.textContent = name
    // Jira wraps it in a block of its own
    const wrapper = el.parentElement?.classList.contains('embeddedObject') ? el.parentElement : el
    wrapper.replaceWith(link)
  }
  return doc.body.innerHTML
}

/** Pictures of this size or smaller, as the page declares them, are icons: they sit in the text */
const ICON_MAX_SIZE = 32
/** What Jira serves its small pictures from: the icons of the site, and the avatars (of a type of ticket, a person…) */
const ICON_PATH = /^\/(images\/icons\/|rest\/api\/\d+\/universal_avatar\/|secure\/(viewavatar|projectavatar|useravatar))/i

/**
 * Whether a picture is an icon or an emoji, which stays in the line of text, rather than an image of the page, which
 * is a block of its own (with a loader, and the viewer to look at it full size). The ticket mentioned in a comment
 * comes with the icon of its type, for one.
 */
function isIcon(img: Element, url: URL) {
  if (img.classList.contains('emoji') || ICON_PATH.test(url.pathname)) return true
  const declared = Math.max(Number(img.getAttribute('width')) || 0, Number(img.getAttribute('height')) || 0)
  return declared > 0 && declared <= ICON_MAX_SIZE
}

/** Where the tickets of an Atlassian cloud site are: `<site>.atlassian.net/browse/KEY-1`, `…/projects/ABC/issues/ABC-1`, or a board's `selectedIssue=KEY-1` */
const TICKET_PATH = /\/(?:browse|issues)\/([A-Z][A-Z0-9_]*-\d+)\/?$/
const TICKET_KEY = /^[A-Z][A-Z0-9_]*-\d+$/

/**
 * The ticket an address of the Atlassian network points at, with whether it is on the person's own site (the only one
 * whose tickets the app can read, and so tell the status of); null for any other address.
 */
export function ticketOfUrl(url: URL, siteOrigin: string): { key: string; own: boolean } | null {
  const own = url.origin === siteOrigin
  if (!own && !(url.protocol === 'https:' && url.hostname.endsWith('.atlassian.net'))) return null
  const selected = url.searchParams.get('selectedIssue')
  const key = TICKET_PATH.exec(url.pathname)?.[1] ?? (selected && TICKET_KEY.test(selected) ? selected : null)
  return key ? { key, own } : null
}

/** How Jira marks a ticket mentioned by its key (an `issue-link`, or the `jira-issue-macro` of a smart link) */
const MENTION_LINK = 'a[data-issue-key], a.issue-link, a.jira-issue-macro-key'

/**
 * Whether the text of a link to a ticket is no text of the author's own, so that the link can become a tag: nothing,
 * the address itself (what Jira makes of one pasted in a description), or the ticket as Jira writes a mention of it
 * (its key, or its key and its summary). A link the author gave a text of their own keeps it, unless Jira says it is a
 * mention.
 */
function isTicketLinkText(a: Element, key: string) {
  const text = (a.textContent ?? '').trim()
  return !text || /^https?:\/\//i.test(text) || text === key || text.startsWith(`${key} `) || a.matches(MENTION_LINK)
}

/**
 * Every link to a ticket, whichever way it was written (a pasted address, or a mention by key, with the icon of the
 * ticket's type and its key underlined), becomes the same tag: the key, and for a ticket of the person's site, its
 * status, which `JiraHtml` fills in once it knows. The icon is dropped, and so is the status Jira writes after a mention,
 * which the tag shows in its own way.
 */
function tagTicketLinks(body: HTMLElement, site: string, siteOrigin: string) {
  for (const a of body.querySelectorAll('a[href]')) {
    // A picture or a video is not a mention: only the small icon of the ticket's type is
    if (a.querySelector('.jira-img-wrap, video, object, embed')) continue
    let url: URL
    try {
      url = new URL(a.getAttribute('href') ?? '', site)
    } catch {
      continue
    }
    const ticket = ticketOfUrl(url, siteOrigin)
    if (!ticket || !isTicketLinkText(a, ticket.key)) continue

    const text = (a.textContent ?? '').trim()
    a.className = 'jira-ticket'
    a.setAttribute('data-ticket', ticket.key)
    if (ticket.own) a.setAttribute('data-own', 'true')
    // A mention with the summary keeps it in the tooltip, as the tag shows the key only
    a.setAttribute('title', text && !/^https?:\/\//i.test(text) ? text : url.href)
    const key = document.createElement('span')
    key.className = 'jira-ticket-key'
    key.textContent = ticket.key
    a.replaceChildren(key)

    if (ticket.own) a.closest('.jira-issue-macro')?.querySelectorAll('.aui-lozenge').forEach((status) => status.remove())
  }
}

/** GitLab (on any host, as it is often self-hosted): `group/…/repo/-/merge_requests/12` */
const MERGE_REQUEST_PATH = /\/([^/]+)\/-\/merge_requests\/(\d+)(?:\/|$)/
/** GitHub: `owner/repo/pull/12`. Bitbucket: `workspace/repo/pull-requests/12` */
const PULL_REQUEST_PATHS: Record<string, RegExp> = {
  'github.com': /^\/[^/]+\/([^/]+)\/pull\/(\d+)(?:\/|$)/,
  'bitbucket.org': /^\/[^/]+\/([^/]+)\/pull-requests\/(\d+)(?:\/|$)/,
}

/** How a merge or pull request is referred to (`repo!12`, `repo#12`), or null for any other address */
export function pullRequestOfUrl(url: URL): string | null {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const merge = MERGE_REQUEST_PATH.exec(url.pathname)
  if (merge) return `${decoded(merge[1])}!${merge[2]}`
  const pull = PULL_REQUEST_PATHS[url.hostname]?.exec(url.pathname)
  return pull ? `${decoded(pull[1])}#${pull[2]}` : null
}

/**
 * Every link to a merge or pull request becomes a tag with its icon. A pasted address is shortened to the repository
 * and number; a text the author gave the link is kept.
 */
function tagPullRequestLinks(body: HTMLElement, site: string) {
  for (const a of body.querySelectorAll('a[href]')) {
    if (a.querySelector('.jira-img-wrap, video, object, embed')) continue
    let url: URL
    try {
      url = new URL(a.getAttribute('href') ?? '', site)
    } catch {
      continue
    }
    const reference = pullRequestOfUrl(url)
    if (!reference) continue

    const text = (a.textContent ?? '').trim()
    const label = document.createElement('span')
    label.textContent = !text || /^https?:\/\//i.test(text) ? reference : text
    a.className = 'jira-pr'
    a.setAttribute('title', url.href)
    a.innerHTML = PULL_REQUEST_ICON
    a.append(label)
  }
}

/**
 * Sanitizes Jira-rendered HTML and makes it displayable:
 * - links to tickets of the Atlassian network, pasted as an address or mentioned by key, become tags (key, and status
 *   once known)
 * - links to merge and pull requests (GitLab, GitHub, Bitbucket) become tags with an icon
 * - images on the Jira site go through the authenticated `jira://` proxy
 * - links to attached videos become players, and so do the videos embedded in the page; `attachments` are the files of
 *   the ticket, which say what an embedded file is
 * - videos already in the page go through the proxy too
 * - links become absolute so they can be opened in the system browser
 */
export function prepareJiraHtml(html: string, site: string, attachments: AttachmentRef[] = []): string {
  const siteOrigin = new URL(site).origin
  const body = DOMPurify.sanitize(embedsToLinks(html, attachments), {
    RETURN_DOM: true,
    FORBID_TAGS: ['style'],
    FORBID_ATTR: ['srcset'],
    // How Jira says that a link is to a video, and which attachment it is
    ADD_ATTR: ['file-preview-type', 'file-preview-id', 'file-preview-title'],
  }) as HTMLElement

  // First, so the thumbnail Jira puts in such a link goes with it
  for (const a of body.querySelectorAll('a[href]')) {
    const video = videoOf(a, site, siteOrigin)
    if (video) a.replaceWith(videoBlock(video))
  }

  // An embedded video comes as a picture of it: the attachment it stands for says that it is a video
  for (const img of body.querySelectorAll('img')) {
    const attachment = attachmentFor(img, attachments, site, siteOrigin)
    if (!attachment?.mimeType.startsWith('video/')) continue
    const link = img.parentElement
    const target = link?.tagName === 'A' && link.children.length === 1 ? link : img
    target.replaceWith(
      videoBlock({
        src: contentUrl(attachment.id),
        href: `${siteOrigin}/rest/api/3/attachment/content/${attachment.id}`,
        filename: attachment.filename,
      }),
    )
  }

  for (const media of body.querySelectorAll('video[src], audio[src], source[src]')) {
    const src = media.getAttribute('src') ?? ''
    try {
      const url = new URL(src, site)
      if (url.origin === siteOrigin) media.setAttribute('src', mediaUrl(`${url.pathname}${url.search}`))
    } catch {
      media.removeAttribute('src')
    }
    if (media.tagName !== 'SOURCE') {
      media.setAttribute('controls', '')
      media.setAttribute('preload', 'metadata')
    }
  }

  for (const img of body.querySelectorAll('img')) {
    // An embedded picture Jira only gave to its media service (or no address at all) is loaded from its attachment
    const attachment = attachmentFor(img, attachments, site, siteOrigin)
    // Only a picture: the thumbnail of a document stays a thumbnail
    if (attachment?.mimeType.startsWith('image/')) {
      const given = img.getAttribute('src')
      let own = false
      try {
        own = !!given && new URL(given, site).origin === siteOrigin
      } catch {
        // no usable address
      }
      if (!own) img.setAttribute('src', contentUrl(attachment.id))
      img.dataset.full = contentUrl(attachment.id)
    }

    const src = img.getAttribute('src')
    if (!src) continue
    let url: URL
    try {
      url = new URL(src, site)
    } catch {
      img.remove()
      continue
    }
    if (url.origin === siteOrigin) img.setAttribute('src', mediaUrl(`${url.pathname}${url.search}`))

    // Inline emoji/icons stay as they are; real images get a wrapper that shows a loader.
    // JiraHtml flips `data-state` to loaded/error once the browser has settled.
    if (isIcon(img, url)) {
      img.classList.add('jira-icon')
      continue
    }
    const wrap = document.createElement('span')
    wrap.className = 'jira-img-wrap'
    wrap.dataset.state = 'loading'
    img.replaceWith(wrap)
    wrap.append(img)

    // A thumbnail linking to the attachment: the viewer shows the attachment itself
    const link = wrap.closest('a[href]')
    if (link) {
      try {
        const target = new URL(link.getAttribute('href') ?? '', site)
        if (target.origin === siteOrigin && ATTACHMENT_PATH.test(target.pathname)) {
          img.dataset.full = mediaUrl(`${target.pathname}${target.search}`)
        }
      } catch {
        // not a link to follow
      }
    }
  }

  tagTicketLinks(body, site, siteOrigin)
  tagPullRequestLinks(body, site)

  for (const a of body.querySelectorAll('a[href]')) {
    try {
      a.setAttribute('href', new URL(a.getAttribute('href')!, site).href)
    } catch {
      a.removeAttribute('href')
    }
  }

  return body.innerHTML
}
