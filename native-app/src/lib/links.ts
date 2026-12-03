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
  if (caseMatch && caseMatch[1] !== 'new' && caseMatch[1] !== 'drafts') {
    return router.push({ pathname: '/case/[id]', params: { id: decodeURIComponent(caseMatch[1]) } })
  }
  const askMatch = /^\/ask\/([0-9a-f-]{36})/i.exec(path)
  if (askMatch) return router.push({ pathname: '/ask/[id]', params: { id: askMatch[1] } })
  if (/^\/alerts\b/.test(path)) return router.push('/alerts')
  return Linking.openURL(/^https?:/i.test(href) ? href : webUrl(path))
}
