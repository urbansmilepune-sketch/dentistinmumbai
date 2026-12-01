// "Ask DentistIn" box at the top of the dentist home (1 Dec 2026). A plain
// GET form: /ask?q=... asks straight away.
export default function AskCard() {
  return (
    <form action="/ask" method="get" style={{ background: '#fff', border: '1px solid #E2E8F0', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label htmlFor="home-ask" style={{ fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 15, color: '#0F1923' }}>Ask DentistIn</label>
      <div style={{ display: 'flex', gap: 8, border: '1.5px solid #1D4ED8', borderRadius: 12, padding: 6, alignItems: 'center' }}>
        <input id="home-ask" name="q" required minLength={10} maxLength={500} placeholder="Ask a clinical question…"
          style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', fontSize: 16, padding: '6px 8px', fontFamily: 'var(--font-body)', background: 'transparent' }} />
        <button type="submit" style={{ minHeight: 40, padding: '0 16px', borderRadius: 9, border: 'none', background: '#1D4ED8', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>Ask</button>
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>Short answers from published research, every point with its source.</p>
    </form>
  )
}
