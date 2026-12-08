'use client'

// Friendly fallback shown when a page crashes, instead of a bare error
// screen. Used by app/error.tsx and app/global-error.tsx. Every crash is
// sent to Sentry so it shows up in the error dashboard and alerts.
import { useEffect } from 'react'
import Link from 'next/link'
import * as Sentry from '@sentry/nextjs'

export default function ErrorScreen({ error, onRetry }: { error: Error & { digest?: string }; onRetry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }}>
      <div style={{ maxWidth: 420, width: '100%', textAlign: 'center', background: '#fff', border: '1px solid #E2E8F0', borderRadius: 16, padding: '32px 24px' }}>
        <div style={{ fontSize: 40, marginBottom: 8 }} aria-hidden>🦷</div>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: '#0F1923', margin: '0 0 8px' }}>Something Went Wrong</h1>
        <p style={{ fontSize: 15, color: '#475569', margin: '0 0 24px', lineHeight: 1.5 }}>
          This page didn&apos;t load properly. We&apos;ve been told about it. Please try again in a moment.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => onRetry()}
            style={{ background: '#1877F2', color: '#fff', border: 'none', borderRadius: 10, padding: '12px 20px', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}
          >
            Try Again
          </button>
          <Link
            href="/"
            style={{ background: '#fff', color: '#1877F2', border: '1px solid #1877F2', borderRadius: 10, padding: '11px 20px', fontSize: 15, fontWeight: 600, textDecoration: 'none' }}
          >
            Go To Home
          </Link>
        </div>
        {error.digest ? (
          <p style={{ fontSize: 12, color: '#94A3B8', margin: '20px 0 0' }}>Error code: {error.digest}</p>
        ) : null}
      </div>
    </div>
  )
}
