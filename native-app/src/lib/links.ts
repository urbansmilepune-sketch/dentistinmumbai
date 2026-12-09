// Opens a dentistIN link inside the app when the app has that screen,
// otherwise in the browser. Used by alerts and phone notifications.
import { Linking } from 'react-native'
import { router } from 'expo-router'
import { webUrl } from './config'

export function openLink(href: string) {
  let path = href
  try {
    if (/^https?:\/\//i.test(href)) {
      const u = new URL(href)
      // Clinic alerts (bookings, changes, reviews) link to the city site's
      // dashboard; open the same thing in the app (7 Dec 2026).
      if (/(^|\.)dentistin[a-z]*\.(in|com)$/i.test(u.hostname) && openClinicPath(u.pathname)) return
      // City-site links (clinic dashboard) stay on the website for now.
      if (!/dentistinindia\.in$/i.test(u.hostname)) return Linking.openURL(href)
      path = u.pathname + u.search
    }
  } catch {
    return Linking.openURL(href)
  }
  if (openClinicPath(path.split(/[?#]/)[0])) return
  // Website-app gaps (7 Dec 2026): home, a single post, Switch to Practising.
  if (/^\/?(?:[?#].*)?$/.test(path)) return router.navigate('/')
  const postMatch = /^\/posts\/([0-9a-f-]{36})/i.exec(path)
  if (postMatch) return router.push({ pathname: '/post-view/[id]', params: { id: postMatch[1] } })
  if (/^\/professional\/me\/switch/.test(path)) return router.push('/switch-practising')
  if (/^\/professional\/me\/edit/.test(path)) return router.push('/edit-about' as never)
  // Tag Colleagues (9 Dec 2026).
  if (/^\/professional\/me\/tags/.test(path)) return router.push('/tag-settings' as never)
  const caseMatch = /^\/cases\/([^/?#]+)\/?(?:[?#].*)?$/.exec(path)
  if (caseMatch && !['new', 'drafts', 'saved'].includes(caseMatch[1])) {
    return router.push({ pathname: '/case/[id]', params: { id: decodeURIComponent(caseMatch[1]) } })
  }
  const askMatch = /^\/ask\/([0-9a-f-]{36})/i.exec(path)
  if (askMatch) return router.push({ pathname: '/ask/[id]', params: { id: askMatch[1] } })
  if (/^\/alerts\b/.test(path)) return router.push('/alerts')
  // Dentist profiles and the events list open in the app (4 Dec 2026).
  const proMatch = /^\/professional\/([^/?#]+)\/?(?:[?#].*)?$/.exec(path)
  if (proMatch) return router.push({ pathname: '/dentist/[slug]', params: { slug: decodeURIComponent(proMatch[1]) } })
  if (/^\/events\/?(?:[?#].*)?$/.test(path)) return router.push('/events')
  // dentistIN Contests (5 Dec 2026).
  if (/^\/contests(?:\/e\/[^/?#]+)?\/?(?:[?#].*)?$/.test(path)) return router.push('/contests')
  // Products, Your Week and listing an event open in the app (Phase 4, Dec 2026).
  if (/^\/products\/ask\b/.test(path)) {
    const c = /[?&]c=([a-z0-9-]+)/i.exec(path)
    return router.push({ pathname: '/product-ask' as never, params: c ? { c: c[1] } : {} })
  }
  const prodMatch = /^\/products\/([0-9a-f-]{36})/i.exec(path)
  if (prodMatch) return router.push({ pathname: '/product/[id]', params: { id: prodMatch[1] } })
  if (/^\/products\/?(?:[?#].*)?$/.test(path)) return router.push('/products')
  if (/^\/week\/?(?:[?#].*)?$/.test(path)) return router.push('/week')
  if (/^\/events\/new\/?(?:[?#].*)?$/.test(path)) return router.push('/event-new')
  // Dentist jobs (4 Dec 2026): /jobs, /jobs/new, /jobs/mine, /jobs/mine/<id>, /jobs/<slug>.
  if (/^\/jobs\/?(?:[?#].*)?$/.test(path)) return router.push('/jobs')
  if (/^\/jobs\/new\/?(?:[?#].*)?$/.test(path)) return router.push('/job-new')
  const myJobMatch = /^\/jobs\/mine\/([0-9a-f-]{36})/i.exec(path)
  if (myJobMatch) return router.push({ pathname: '/job-applicants/[id]', params: { id: myJobMatch[1] } })
  if (/^\/jobs\/mine\/?(?:[?#].*)?$/.test(path)) return router.push('/my-jobs')
  const jobMatch = /^\/jobs\/([^/?#]+)\/?(?:[?#].*)?$/.exec(path)
  if (jobMatch) return router.push({ pathname: '/job/[id]', params: { id: decodeURIComponent(jobMatch[1]) } })
  // Private messages: /messages, /messages/<chat id>, /messages/to/<slug>.
  const chatMatch = /^\/messages\/([0-9a-f-]{36})/i.exec(path)
  if (chatMatch) return router.push({ pathname: '/chat/[id]', params: { id: chatMatch[1] } })
  const toMatch = /^\/messages\/to\/([^/?#]+)/.exec(path)
  if (toMatch) return router.push({ pathname: '/chat/[id]', params: { id: 'new', to: decodeURIComponent(toMatch[1]) } })
  if (/^\/messages\/?(?:[?#].*)?$/.test(path)) return router.push('/inbox')
  // Together features from dentistinindia.in (7 Dec 2026).
  if (/^\/communities\/new\/?(?:[?#].*)?$/.test(path)) return router.push('/community-new')
  const commManage = /^\/c\/([^/?#]+)\/manage/.exec(path)
  if (commManage) return router.push({ pathname: '/community-manage/[slug]', params: { slug: decodeURIComponent(commManage[1]) } })
  if (/^\/milestone\//.test(path)) return router.push('/milestones')
  const commPost = /^\/c\/([^/?#]+)\/p\/([0-9a-f-]{36})/i.exec(path)
  if (commPost) return router.push({ pathname: '/community-post/[id]', params: { id: commPost[2] } })
  const comm = /^\/c\/([^/?#]+)\/?(?:\?(?:.*&)?i=([A-Za-z0-9]+))?/.exec(path)
  if (comm && !/\/manage/.test(path)) return router.push({ pathname: '/community/[slug]', params: comm[2] ? { slug: decodeURIComponent(comm[1]), i: comm[2] } : { slug: decodeURIComponent(comm[1]) } })
  const simple: Record<string, string> = {
    brief: '/brief', milestones: '/milestones', corner: '/corner', help: '/help', mentors: '/mentors', boards: '/boards',
    seniors: '/seniors', batch: '/batch', 'case-night': '/case-night', communities: '/communities', together: '/together',
    verify: '/verify', account: '/account', claim: '/claim', experts: '/dentists', dentists: '/dentists',
    opinions: '/opinions', cases: '/cases', products: '/products',
  }
  const first = /^\/([a-z-]+)\/?(?:[?#].*)?$/.exec(path)
  if (first && simple[first[1]]) return router.push(simple[first[1]] as never)
  if (/^\/year\//.test(path)) return router.push('/year')
  return Linking.openURL(/^https?:/i.test(href) ? href : webUrl(path))
}

/** A dentist's profile, inside the app. */
export function openDentist(slug: string) {
  return router.push({ pathname: '/dentist/[slug]', params: { slug } })
}

/** The clinic dashboard's pages that the app has natively. True if handled. */
function openClinicPath(p: string): boolean {
  const m = /^\/for-dentists\/dashboard(?:\/([a-z-]+))?\/?$/.exec(p)
  if (!m) return false
  const page = m[1] || ''
  if (page === 'appointments' || page === '') {
    router.navigate({ pathname: '/clinic', params: page === 'appointments' ? { view: 'requests' } : {} })
    return true
  }
  const screens: Record<string, string> = { reviews: '/reviews', notifications: '/alert-settings', patients: '/patients', recalls: '/recalls', leaflets: '/leaflets' }
  if (screens[page]) { router.push(screens[page] as never); return true }
  router.navigate('/clinic')
  return true
}
