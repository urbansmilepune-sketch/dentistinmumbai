// Site health card for the admin Command centre (1 Dec 2026).
//
//  - Nightly jobs: last run of each Vercel cron, from the cron_runs table
//    (written by withCronLog in src/lib/cronLog.ts).
//  - Errors: unresolved Sentry issues seen in the last 24 hours. Needs
//    SENTRY_AUTH_TOKEN (scope event:read), SENTRY_ORG and SENTRY_PROJECT in
//    Vercel; SENTRY_API_BASE is optional (default https://sentry.io).
//  - Google: clicks and impressions from Search Console for the last 7 days
//    vs the 7 before. Needs GSC_SERVICE_ACCOUNT_JSON (the service account's
//    JSON key, raw or base64) and GSC_SITES (comma list, e.g.
//    "sc-domain:dentistinpune.in,sc-domain:dentistinindia.in"); the service
//    account must be added as a user on each property.
//  - SQL files: probes one column or table from each recent SQL file, so the
//    admin sees which ones still need running.
//
// Every part is best-effort and time-boxed; nothing here can break the page.

import { createSign } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isMissingColumnError } from '@/lib/national'
import { CRON_JOBS } from '@/lib/cronLog'

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface CronStatus { job: string; label: string; lastRun: string | null; ok: boolean | null; late: boolean; detail: string | null }
export interface SiteHealth {
  crons: CronStatus[] | null
  sentry: { state: 'off' } | { state: 'error'; message: string } | { state: 'ok'; count: number; more: boolean; top: { title: string; events: number; link: string }[] }
  google: { state: 'off' } | { state: 'error'; message: string } | { state: 'ok'; sites: { site: string; clicks: number; prevClicks: number; impressions: number; prevImpressions: number }[] }
  sqlPending: { file: string; done: boolean }[]
}

const TIMEOUT_MS = 5000

async function fetchJson(url: string, init: RequestInit = {}): Promise<any> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: 'no-store' })
    const text = await res.text()
    if (!res.ok) throw new Error(`${res.status} ${text.slice(0, 120)}`)
    return text ? JSON.parse(text) : null
  } finally {
    clearTimeout(t)
  }
}

// ── nightly jobs ──
async function loadCrons(db: SupabaseClient): Promise<CronStatus[] | null> {
  const since = new Date(Date.now() - 35 * 86400000).toISOString()
  const { data, error } = await db.from('cron_runs').select('job, ok, detail, created_at')
    .gte('created_at', since).order('created_at', { ascending: false }).limit(5000)
  if (error) return null
  const last = new Map<string, any>()
  for (const r of data || []) if (!last.has(r.job)) last.set(r.job, r)
  const now = Date.now()
  return CRON_JOBS.map(j => {
    const r = last.get(j.job)
    const lastRun = r?.created_at ?? null
    // No row yet = not logged since this shipped (not counted as late).
    const late = !!lastRun && now - Date.parse(lastRun) > j.everyHours * 3600000 * 1.15 + 3600000
    return { job: j.job, label: j.label, lastRun, ok: r ? !!r.ok : null, late, detail: r?.detail ?? null }
  })
}

// ── Sentry ──
async function loadSentry(): Promise<SiteHealth['sentry']> {
  const token = process.env.SENTRY_AUTH_TOKEN
  const org = process.env.SENTRY_ORG
  const project = process.env.SENTRY_PROJECT
  if (!token || !org || !project) return { state: 'off' }
  const base = (process.env.SENTRY_API_BASE || 'https://sentry.io').replace(/\/$/, '')
  try {
    const url = `${base}/api/0/projects/${encodeURIComponent(org)}/${encodeURIComponent(project)}/issues/?query=${encodeURIComponent('is:unresolved lastSeen:-24h')}&statsPeriod=24h&limit=26`
    const issues = (await fetchJson(url, { headers: { Authorization: `Bearer ${token}` } })) as any[]
    const list = Array.isArray(issues) ? issues : []
    return {
      state: 'ok',
      count: Math.min(list.length, 25),
      more: list.length > 25,
      top: list.slice(0, 3).map(i => ({ title: String(i.title || 'Error').slice(0, 90), events: Number(i.count) || 0, link: String(i.permalink || '') })),
    }
  } catch (e: any) {
    return { state: 'error', message: e?.message?.slice(0, 120) || 'failed' }
  }
}

// ── Google Search Console ──
function b64url(s: string | Buffer) {
  return Buffer.from(s).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}
function readServiceAccount(): { client_email: string; private_key: string } | null {
  const raw = process.env.GSC_SERVICE_ACCOUNT_JSON
  if (!raw) return null
  try {
    const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
    const j = JSON.parse(text)
    if (!j.client_email || !j.private_key) return null
    return { client_email: j.client_email, private_key: String(j.private_key).replace(/\\n/g, '\n') }
  } catch {
    return null
  }
}
async function googleToken(sa: { client_email: string; private_key: string }): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }))
  const signer = createSign('RSA-SHA256')
  signer.update(`${header}.${claim}`)
  const sig = b64url(signer.sign(sa.private_key))
  const body = new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claim}.${sig}` })
  const j = await fetchJson('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString(),
  })
  if (!j?.access_token) throw new Error('no token')
  return j.access_token
}
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10)
async function loadGoogle(): Promise<SiteHealth['google']> {
  const sites = (process.env.GSC_SITES || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 8)
  const sa = readServiceAccount()
  if (!sa || !sites.length) return { state: 'off' }
  try {
    const token = await googleToken(sa)
    // Search Console data lags ~2 days: compare days -9..-3 with -16..-10.
    const DAY = 86400000
    const end = Date.now() - 3 * DAY
    const curRange = { startDate: ymd(end - 6 * DAY), endDate: ymd(end) }
    const prevRange = { startDate: ymd(end - 13 * DAY), endDate: ymd(end - 7 * DAY) }
    const query = async (site: string, range: { startDate: string; endDate: string }) => {
      const j = await fetchJson(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...range, dimensions: [] }),
      })
      const r = j?.rows?.[0]
      return { clicks: Number(r?.clicks) || 0, impressions: Number(r?.impressions) || 0 }
    }
    const out = await Promise.all(sites.map(async site => {
      const [cur, prev] = await Promise.all([query(site, curRange), query(site, prevRange)])
      return { site: site.replace(/^sc-domain:/, '').replace(/^https?:\/\//, '').replace(/\/$/, ''), clicks: cur.clicks, prevClicks: prev.clicks, impressions: cur.impressions, prevImpressions: prev.impressions }
    }))
    return { state: 'ok', sites: out.sort((a, b) => b.clicks - a.clicks) }
  } catch (e: any) {
    return { state: 'error', message: e?.message?.slice(0, 120) || 'failed' }
  }
}

// ── SQL files run? ──
// One probe per file in /mnt/project-files (project folder / file name).
const SQL_PROBES: { file: string; table: string; column: string }[] = [
  { file: 'admin-command-centre/1-run-in-supabase.sql', table: 'cron_runs', column: 'id' },
  { file: 'clinic-stamp/1-run-in-supabase.sql', table: 'dentists', column: 'stamp_updated_at' },
  { file: 'case-comments/2-run-in-supabase.sql', table: 'case_comments', column: 'parent_id' },
  { file: 'whatsapp-failures/1-run-in-supabase.sql', table: 'whatsapp_send_log', column: 'id' },
  { file: 'first-case/1-run-in-supabase.sql', table: 'dentists', column: 'first_case_nudges' },
  { file: 'weekly-activity/1-run-in-supabase.sql', table: 'dentists', column: 'week_recap_sent_at' },
  { file: 'case-drafts/1-run-in-supabase.sql', table: 'case_drafts', column: 'id' },
  { file: 'whatsapp-case-details/1-run-in-supabase.sql', table: 'whatsapp_case_drafts', column: 'link_sent_at' },
  { file: 'network-v2/5-webhook-outcome.sql', table: 'whatsapp_inbound_log', column: 'outcome' },
]
async function loadSqlProbes(db: SupabaseClient) {
  return Promise.all(SQL_PROBES.map(async p => {
    const { error } = await db.from(p.table).select(p.column).limit(1)
    return { file: p.file, done: !error || !isMissingColumnError(error) }
  }))
}

export async function loadSiteHealth(db: SupabaseClient): Promise<SiteHealth> {
  const [crons, sentry, google, sqlPending] = await Promise.all([
    loadCrons(db).catch(() => null),
    loadSentry(),
    loadGoogle(),
    loadSqlProbes(db).catch(() => []),
  ])
  return { crons, sentry, google, sqlPending }
}
