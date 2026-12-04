/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows here are untyped */
// GET /api/app/dentists?q=&city=<slug|all>&spec=<slug>  (App Home v2, 3 Dec 2026)
// The app's Dentists tab: everyone on DentistIn, so a dentist can see who
// else is here and follow them. Without a search it returns groups:
// Active this week, Near you, Followed by people you follow, then everyone
// else. Sorted by real activity only: nobody can pay to be higher.
// Never returns phone numbers or emails.
import { NextRequest, NextResponse } from 'next/server'
import { appDentist, fail, serviceDb } from '@/lib/appApi'
import { loadBlockedIds } from '@/lib/blocks'
import { cityNameOf } from '@/lib/national'
import { isStudent, personName, studentLine } from '@/lib/student'
import { getSpecialty } from '@/lib/dentalSpecialties'
import { followedIds } from '@/lib/followDigest'
import { haversineKm } from '@/lib/distance'
import { shownPhoto } from '@/lib/networkPrivacy'

export const dynamic = 'force-dynamic'

const SELECT = 'id, name, slug, city, clinic_name, profile_photo, network_privacy, qualifications, top_skills, specialties, is_verified, lat, lng, created_at, areas(name), account_type, student_course, student_branch, college, study_year'
const WEEK = 7 * 86400000

interface Item {
  id: string; slug: string; name: string; photo: string | null; verified: boolean
  line: string; sub: string; following: boolean
}

function what(d: any, cases: number): string {
  const skills: string[] = Array.isArray(d.top_skills) ? d.top_skills : []
  const specs: string[] = Array.isArray(d.specialties) ? d.specialties : []
  return skills[0] || specs[0] || (cases ? 'Shares cases' : 'Dentist')
}

export async function GET(request: NextRequest) {
  const db = serviceDb()
  const me = await appDentist(request, db)
  if (!me) return fail('Please sign in again.', 401)
  const sp = request.nextUrl.searchParams
  const q = (sp.get('q') || '').replace(/^\s*dr\.?\s+/i, '').replace(/[^a-zA-Z0-9 .'-]/g, '').trim().slice(0, 40)
  const spec = getSpecialty(sp.get('spec'))

  const { data: meRow } = await db.from('dentists').select('id, city, lat, lng').eq('id', me.id).maybeSingle()
  const myCity: string | null = meRow?.city || null
  const cityParam = sp.get('city')
  const city = cityParam === 'all' ? null : (cityParam && cityNameOf(cityParam) ? cityParam : myCity)

  let dq = db.from('dentists').select(SELECT).eq('is_active', true).neq('id', me.id).limit(1500)
  if (city) dq = dq.eq('city', city)
  if (q.length >= 2) {
    const like = `%${q.replace(/\s+/g, '%')}%`
    dq = dq.or(`name.ilike.${like},clinic_name.ilike.${like}`)
  }
  const [{ data: rows, error }, blocked, following] = await Promise.all([dq, loadBlockedIds(db, me.id), followedIds(db, me.id)])
  if (error) return fail('Could not load dentists. Please try again.', 500)
  let pool = ((rows || []) as any[]).filter(d => d.slug && !blocked.has(d.id))

  // Approved cases per dentist (also how a specialty filter finds people).
  const ids = pool.map(d => d.id)
  const since = new Date(Date.now() - WEEK).toISOString()
  const [caseRes, recentCases, recentPosts, recentComments, recentReplies, theirFollows] = await Promise.all([
    ids.length ? db.from('cases').select('dentist_id, specialty').eq('status', 'approved').in('dentist_id', ids).limit(5000) : Promise.resolve({ data: [] as any[] }),
    db.from('cases').select('dentist_id').gte('created_at', since).limit(2000),
    db.from('network_posts').select('dentist_id').eq('status', 'live').gte('created_at', since).limit(2000),
    db.from('case_comments').select('dentist_id').gte('created_at', since).limit(3000),
    db.from('network_post_replies').select('dentist_id').gte('created_at', since).limit(3000),
    following.length ? db.from('dentist_follows').select('following_id').in('follower_id', following).limit(5000) : Promise.resolve({ data: [] as any[] }),
  ])
  const cases = new Map<string, number>()
  const specCases = new Map<string, number>()
  for (const c of (caseRes.data || []) as any[]) {
    cases.set(c.dentist_id, (cases.get(c.dentist_id) || 0) + 1)
    if (spec && c.specialty === spec.slug) specCases.set(c.dentist_id, (specCases.get(c.dentist_id) || 0) + 1)
  }
  if (spec) {
    const word = spec.label.toLowerCase().split(/[ &]/)[0]
    const lists = (d: any) => [...(d.top_skills || []), ...(d.specialties || [])].join(' ').toLowerCase().includes(word.slice(0, 5))
    pool = pool.filter(d => specCases.has(d.id) || lists(d))
  }
  const activity = new Map<string, number>()
  for (const res of [recentCases, recentPosts, recentComments, recentReplies]) {
    for (const r of ((res as any).data || []) as any[]) activity.set(r.dentist_id, (activity.get(r.dentist_id) || 0) + 1)
  }
  const mutual = new Map<string, number>()
  for (const r of ((theirFollows as any).data || []) as any[]) mutual.set(r.following_id, (mutual.get(r.following_id) || 0) + 1)
  const followSet = new Set(following)
  const here = meRow?.lat && meRow?.lng ? { lat: Number(meRow.lat), lng: Number(meRow.lng) } : null

  const item = (d: any, extra?: string): Item => {
    const n = cases.get(d.id) || 0
    const area = d.areas?.name || null
    const place = city ? area : (cityNameOf(d.city) || area)
    const facts = [n ? `${n} case${n === 1 ? '' : 's'}` : null, extra || null].filter(Boolean).join(' · ')
    return {
      id: d.id, slug: d.slug, name: personName(d.name, d), photo: shownPhoto(d), verified: !!d.is_verified && !isStudent(d),
      line: isStudent(d) ? `Student · ${studentLine(d)}` : [what(d, n), place].filter(Boolean).join(' · '),
      sub: facts || (d.clinic_name || ''),
      following: followSet.has(d.id),
    }
  }

  const total = pool.length
  const active = pool.filter(d => activity.has(d.id)).length
  const byName = (a: any, b: any) => String(a.name).localeCompare(String(b.name))

  if (q.length >= 2 || spec) {
    const list = [...pool].sort((a, b) => (specCases.get(b.id) || 0) - (specCases.get(a.id) || 0) || (cases.get(b.id) || 0) - (cases.get(a.id) || 0) || byName(a, b)).slice(0, 80)
    return NextResponse.json({ city, cityName: cityNameOf(city), total, active, sections: [{ key: 'results', title: q ? 'Results' : `${spec!.label}`, items: list.map(d => item(d)) }] }, { headers: { 'Cache-Control': 'no-store' } })
  }

  const used = new Set<string>()
  const take = (list: any[], n: number, extra?: (d: any) => string | undefined) => {
    const out: Item[] = []
    for (const d of list) {
      if (out.length >= n) break
      if (used.has(d.id)) continue
      used.add(d.id)
      out.push(item(d, extra?.(d)))
    }
    return out
  }
  const notFollowed = pool.filter(d => !followSet.has(d.id))
  const sections: Array<{ key: string; title: string; items: Item[] }> = []
  const activeList = take([...notFollowed].filter(d => activity.has(d.id)).sort((a, b) => (activity.get(b.id)! - activity.get(a.id)!) || byName(a, b)), 8)
  if (activeList.length) sections.push({ key: 'active', title: 'Active this week', items: activeList })
  if (here && city === myCity) {
    const near = notFollowed.filter(d => d.lat && d.lng).map(d => ({ d, k: haversineKm(here.lat, here.lng, Number(d.lat), Number(d.lng)) }))
      .filter(x => x.k <= 15).sort((a, b) => a.k - b.k)
    const nearList = take(near.map(x => x.d), 8, d => { const k = near.find(x => x.d === d)!.k; return k < 1 ? 'under 1 km' : `${k.toFixed(1)} km` })
    if (nearList.length) sections.push({ key: 'near', title: 'Near you', items: nearList })
  }
  const mutualList = take(notFollowed.filter(d => mutual.has(d.id)).sort((a, b) => mutual.get(b.id)! - mutual.get(a.id)!), 8, d => `followed by ${mutual.get(d.id)} you follow`)
  if (mutualList.length) sections.push({ key: 'mutual', title: 'Followed by people you follow', items: mutualList })
  const newList = take(notFollowed.filter(d => Date.parse(d.created_at) > Date.now() - 30 * 86400000).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)), 6, () => 'new')
  if (newList.length) sections.push({ key: 'new', title: 'New on DentistIn', items: newList })
  const rest = take([...pool].sort((a, b) => (cases.get(b.id) || 0) - (cases.get(a.id) || 0) || byName(a, b)), 120)
  if (rest.length) sections.push({ key: 'all', title: city ? `Everyone in ${cityNameOf(city)}` : 'Everyone', items: rest })

  return NextResponse.json({ city, cityName: cityNameOf(city), total, active, following: following.length, sections }, { headers: { 'Cache-Control': 'no-store' } })
}
