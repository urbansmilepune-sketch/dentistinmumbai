// Opens a DentistIn link inside the app when the app has that screen,
// otherwise in the browser. Used by alerts and phone notifications.
import { Linking } from 'react-native'
import { router } from 'expo-router'
import { webUrl } from './config'

export function openLink(href: string) {
  let path = href
  try {
    if (/^https?:\/\//i.test(href)) {
      const u = new URL(href)
      // City-site links (clinic dashboard) stay on the website for now.
      if (!/dentistinindia\.in$/i.test(u.hostname)) return Linking.openURL(href)
      path = u.pathname + u.search
    }
  } catch {
    return Linking.openURL(href)
  }
  const caseMatch = /^\/cases\/([^/?#]+)\/?(?:[?#].*)?$/.exec(path)
  if (caseMatch && !['new', 'drafts', 'saved'].includes(caseMatch[1])) {
    return router.push({ pathname: '/case/[id]', params: { id: decodeURIComponent(caseMatch[1]) } })
  }
  const askMatch = /^\/ask\/([0-9a-f-]{36})/i.exec(path)
  if (askMatch) return router.push({ pathname: '/ask/[id]', params: { id: askMatch[1] } })
  if (/^\/alerts\b/.test(path)) return router.push('/alerts')
  // Private messages: /messages, /messages/<chat id>, /messages/to/<slug>.
  const chatMatch = /^\/messages\/([0-9a-f-]{36})/i.exec(path)
  if (chatMatch) return router.push({ pathname: '/chat/[id]', params: { id: chatMatch[1] } })
  const toMatch = /^\/messages\/to\/([^/?#]+)/.exec(path)
  if (toMatch) return router.push({ pathname: '/chat/[id]', params: { id: 'new', to: decodeURIComponent(toMatch[1]) } })
  if (/^\/messages\/?(?:[?#].*)?$/.test(path)) return router.push('/inbox')
  return Linking.openURL(/^https?:/i.test(href) ? href : webUrl(path))
}

/** A dentist's public profile (the website page for now). */
export function openDentist(slug: string) {
  return Linking.openURL(webUrl(`/professional/${encodeURIComponent(slug)}`))
}
