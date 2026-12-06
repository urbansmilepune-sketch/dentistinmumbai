'use client' // Error boundaries must be Client Components

// Shown only when the root layout itself crashes, so it brings its own
// <html> and <body>.
import ErrorScreen from '@/components/ErrorScreen'

export default function GlobalError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#F8FAFC' }}>
        <title>Something Went Wrong | DentistIn</title>
        <ErrorScreen error={error} onRetry={unstable_retry} />
      </body>
    </html>
  )
}
