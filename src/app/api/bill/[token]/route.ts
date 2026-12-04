// GET /api/bill/<token>  (Phase 2 front desk, Dec 2026)
// The invoice PDF behind a signed link the clinic shared from the app
// (see src/lib/billLink.ts). Same layout as the dashboard's PDF download.
// No sign-in: the token itself names the one bill it opens.
import { NextRequest, NextResponse } from 'next/server'
import { serviceDb } from '@/lib/appApi'
import { checkBillToken } from '@/lib/billLink'
import { buildInvoicePdf, type Invoice, type InvoiceDentist } from '@/lib/invoicePdf'
import { serverInvoiceLoaders } from '@/lib/invoicePdfServer'

export const dynamic = 'force-dynamic'

function page(msg: string, status: number) {
  return new NextResponse(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bill</title><body style="font-family:system-ui,sans-serif;padding:40px 20px;text-align:center;color:#0F1923"><h2>${msg}</h2><p style="color:#64748B">Please ask the clinic to send the bill again.</p></body>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params
  const check = checkBillToken(token)
  if (!check.ok) return page(check.reason === 'expired' ? 'This bill link has expired.' : 'This bill link is not valid.', check.reason === 'expired' ? 410 : 404)
  const db = serviceDb()
  const { data: inv } = await db.from('invoices')
    .select('id, dentist_id, invoice_no, invoice_date, items, subtotal, discount, gst_amount, total, payment_method, payment_status, notes, patients(name, phone)')
    .eq('id', check.invoiceId).maybeSingle()
  if (!inv) return page('This bill was not found.', 404)
  const { data: d } = await db.from('dentists')
    .select('name, degree, clinic_name, phone, whatsapp, address, mci_number, city, clinic_logo_url, signature_url, stamp_updated_at, areas(name)')
    .eq('id', inv.dentist_id).maybeSingle()
  if (!d) return page('This bill was not found.', 404)
  const patient = Array.isArray(inv.patients) ? inv.patients[0] : inv.patients
  const areas = Array.isArray(d.areas) ? d.areas[0] : d.areas
  try {
    const doc = await buildInvoicePdf({ ...(inv as unknown as Invoice), patients: patient ?? null },
      { ...(d as unknown as InvoiceDentist), areas: areas ?? null }, serverInvoiceLoaders(inv.dentist_id as string))
    const bytes = Buffer.from(doc.output('arraybuffer'))
    const name = `Invoice-${String(inv.invoice_no || 'bill').replace(/[^\w-]/g, '')}.pdf`
    return new NextResponse(bytes, {
      headers: {
        'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${name}"`,
        'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex',
      },
    })
  } catch (e) {
    console.error('[bill pdf] failed', (e as Error).message)
    return page('Could not make the bill PDF right now.', 500)
  }
}
