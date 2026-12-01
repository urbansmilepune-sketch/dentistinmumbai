# DentistIn for Dentists (store app)

A Capacitor app that opens https://dentistinindia.in, so every website change
reaches the app the same day. Android first; iPhone follows.

- App id: `in.dentistinindia.app` (also the Apple bundle id)
- Opens: `https://dentistinindia.in/?source=app`; the city dashboards (all
  city domains) stay inside the app; other sites open in the browser.
- No internet: shows `www/offline.html` with a Try again button.
- dentistinindia.in links open the app (Android App Links). Needs
  `ANDROID_CERT_SHA256` in Vercel, see `src/app/.well-known/assetlinks.json`.
- The app's user agent contains `DentistInApp/`; the website hides Google and
  Apple sign-in there (Google blocks sign-in inside app web views).

## Test build
Every push that changes `mobile/` runs the "Android app" GitHub Action. Open
the run, download `dentistin-app-debug-apk` and install it on an Android phone.

## Local build (needs Android Studio)
    cd mobile && npm ci && npx cap sync android && npx cap open android

## Phone alerts (Firebase)
- Website side: `src/lib/fcm.ts` (sends), `src/lib/appBridge.ts` + `src/components/AppBridge.tsx`
  (token + tap handling), `AppAlertsCard` on the dentist home. Table `dentist_app_tokens`
  (`supabase/migrations/20261201180000_app_push_tokens.sql`).
- GitHub secret `GOOGLE_SERVICES_JSON` = contents of google-services.json. The build then
  adds `; push` to the user agent so the website offers "Turn on alerts".
- Vercel env `FCM_SERVICE_ACCOUNT` = the Firebase service-account JSON. Without it no
  alerts are sent.
- Every web-push alert (bookings, changes, reviews, replies, opinions, 7 PM summary) also
  goes to the app through `notifyClinic` / `notifyNetwork` in `src/lib/push.ts`.

## Play Store build
GitHub secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
`ANDROID_KEY_PASSWORD` (made by `make-upload-key-mac.sh` in project files). The Action then
also builds `dentistin-app-release-aab` to upload in Play Console. Version code = run number.
