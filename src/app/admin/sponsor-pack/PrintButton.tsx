'use client'

export default function PrintButton() {
  return (
    <button onClick={() => window.print()}
      style={{ minHeight: 44, padding: '0 18px', borderRadius: 10, border: 0, background: '#1877F2', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
      Save As PDF
    </button>
  )
}
