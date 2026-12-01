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
