// Android App Links (1 Dec 2026): lets dentistinindia.in links open the
// DentistIn for Dentists app. The fingerprint is the app signing key's
// SHA-256 from Play Console > Test and release > App integrity, set in
// Vercel as ANDROID_CERT_SHA256 (comma-separate several, e.g. upload + Play
// key). Empty list until then, which simply means links open in the browser.

const PACKAGE = 'in.dentistinindia.app'

export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
  const body = prints.length
    ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: PACKAGE, sha256_cert_fingerprints: prints } }]
    : []
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } })
}
