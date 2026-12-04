/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase rows */
// GET  /api/admin/jobs            open, paused and reported jobs (newest first)
// POST /api/admin/jobs { jobId }  take a job down (applicants' applications close)
// Admin › Jobs (dentist jobs board, 4 Dec 2026).
import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/adminAuth'
import { cityNameOf } from '@/lib/national'
import { drName } from '@/lib/dentistName'
import { jobTitle, payLine, removeJob, type JobRow } from '@/lib/jobs'

export const dynamic = 'force-dynamic'

export async function GET() {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await db.from('jobs').select('id, slug, dentist_id, role, specialty, pay_unit, pay_min, pay_max, negotiable, city, area_name, clinic_name, status, created_at')
    .in('status', ['open', 'paused']).order('created_at', { ascending: false }).limit(300)
  if (error) return NextResponse.json({ sql_run: false, jobs: [] })
  const rows = (data || []) as any[]
  const ids = rows.map(r => r.id)
  const [{ data: reports }, { data: apps }, { data: ds }] = await Promise.all([
    ids.length ? db.from('job_reports').select('job_id, reason').in('job_id', ids) : Promise.resolve({ data: [] as any[] }),
    ids.length ? db.from('job_applications').select('job_id').in('job_id', ids) : Promise.resolve({ data: [] as any[] }),
    rows.length ? db.from('dentists').select('id, name, slug').in('id', rows.map(r => r.dentist_id)) : Promise.resolve({ data: [] as any[] }),
  ])
  const rep = new Map<string, string[]>()
  for (const r of (reports || []) as any[]) rep.set(r.job_id, [...(rep.get(r.job_id) || []), r.reason])
  const cnt = new Map<string, number>()
  for (const a of (apps || []) as any[]) cnt.set(a.job_id, (cnt.get(a.job_id) || 0) + 1)
  const who = new Map(((ds || []) as any[]).map(d => [d.id, d]))
  const jobs = rows.map(r => ({
    id: r.id, slug: r.slug, title: jobTitle(r as JobRow), pay: payLine(r as JobRow), status: r.status, created_at: r.created_at,
    place: [r.area_name, cityNameOf(r.city)].filter(Boolean).join(', '), clinic: r.clinic_name,
    poster: who.get(r.dentist_id) ? { name: drName(who.get(r.dentist_id).name), slug: who.get(r.dentist_id).slug } : null,
    applicants: cnt.get(r.id) || 0, reports: rep.get(r.id) || [],
  })).sort((a, b) => b.reports.length - a.reports.length)
  return NextResponse.json({ sql_run: true, jobs })
}

export async function POST(request: NextRequest) {
  const db = await requireAdmin()
  if (!db) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null) as { jobId?: unknown } | null
  const jobId = typeof body?.jobId === 'string' && /^[0-9a-f-]{36}$/i.test(body.jobId) ? body.jobId : null
  if (!jobId) return NextResponse.json({ error: 'Job not found.' }, { status: 400 })
  const ok = await removeJob(jobId, db)
  if (!ok) return NextResponse.json({ error: 'Job not found.' }, { status: 404 })
  return NextResponse.json({ success: true })
}
