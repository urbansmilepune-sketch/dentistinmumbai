// GET /api/app/recalls  (React Native app, Dec 2026)
// Recall and follow-up reminders still open (pending or sent), soonest first,
// like the dashboard's Recalls page. Read through RLS as the dentist.
// Sending uses the existing POST /api/dentist/recalls/[id]/send.
import { NextResponse } from 'next/server'
import { appClinicClient, fail, roleBlocked } from '@/lib/appApi'

export const dynamic = 'force-dynamic'

export async function GET() {
  const c = await appClinicClient()
  if (!c) return fail('Please sign in again.', 401)
  if (roleBlocked(c.role, ['reception'])) return fail('Your clinic role cannot open this. Ask the clinic owner.', 403)
  const { data, error } = await c.supabase.from('recall_reminders')
    .select('id, reminder_type, due_date, status, sent_at, notes, message_channel, patients(id, name, phone)')
    .eq('dentist_id', c.dentist.id).in('status', ['pending', 'sent'])
    .order('due_date', { ascending: true }).limit(300)
  if (error) return fail('Could not load recalls. Please try again.', 500)
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const recalls = (data || []).map(r => {
    const p = (Array.isArray(r.patients) ? r.patients[0] : r.patients) as { id?: string; name?: string; phone?: string } | null
    return {
      id: r.id as string, type: (r.reminder_type as string) || 'recall', due: r.due_date as string, status: r.status as string,
      sentAt: (r.sent_at as string) || null, notes: (r.notes as string) || null, channel: (r.message_channel as string) || null,
      patientId: p?.id || null, patientName: p?.name || 'Patient', phone: p?.phone || null,
    }
  })
  return NextResponse.json({ today, recalls }, { headers: { 'Cache-Control': 'no-store' } })
}
