'use client'

// Admin › Sponsor Audience (9 Dec 2026). Data: /api/admin/ceo?view=sponsor.
// "Download Sponsor Pack" opens /admin/sponsor-pack, a clean page to save as PDF.

import { useCallback, useEffect, useState } from 'react'
import type { Sponsor } from '@/lib/adminCeo'
import SponsorView from './SponsorView'
import { C, ErrorBox, Loading } from './ceoUi'

export default function SponsorTab() {
  const [data, setData] = useState<Sponsor | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => {
    setError(null)
    fetch('/api/admin/ceo?view=sponsor', { cache: 'no-store' })
      .then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Could not load'); setData(j) })
      .catch(e => setError(e.message || 'Could not load'))
  }, [])
  useEffect(() => { load() }, [load])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>Sponsor Audience</h1>
          <div style={{ fontSize: 14, color: C.muted, marginTop: 4 }}>The numbers a dental brand pays for. Totals only, never names. Groups under 10 dentists are combined.</div>
        </div>
        <a href="/admin/sponsor-pack" target="_blank" rel="noopener noreferrer"
          style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', padding: '0 18px', borderRadius: 10, background: C.blue, color: '#fff', fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>
          Download Sponsor Pack (PDF)
        </a>
      </header>
      {error && <ErrorBox msg={error} retry={load} />}
      {!data && !error && <Loading what="sponsor numbers" />}
      {data && <SponsorView data={data} />}
    </div>
  )
}
