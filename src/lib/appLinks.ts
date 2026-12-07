// Small helpers for app API replies (7 Dec 2026): website links in loader
// results become ids or plain paths the app's openLink() understands.

/** "/cases/abc-123" → "abc-123" (the app opens /case/[id]); else null. */
export function appCaseId(href: string | null | undefined): string | null {
  const m = /^\/cases\/([^/?#]+)/.exec(String(href || ''))
  return m && !['new', 'drafts', 'saved'].includes(m[1]) ? decodeURIComponent(m[1]) : null
}

/** Keeps a link as a path (the app routes known paths, else opens the website). */
export function appTextPath(href: string | null | undefined): string {
  const h = String(href || '/')
  return h.replace(/^https?:\/\/(www\.)?dentistinindia\.in/i, '') || '/'
}
