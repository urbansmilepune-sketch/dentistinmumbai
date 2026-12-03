# DentistIn for Dentists: React Native app

This is the new native app for dentists, built with Expo (React Native). It replaces the Capacitor wrapper in `mobile/` once it can do everything the wrapper does. Ashish chose this option on 2 Dec 2026, and the design follows the v2 mockup (https://claude.ai/artifact/P2dKSRgcgHzSZvCSG5927t).

- Package id: `in.dentistinindia.app`. It is the same as the Capacitor app, so this app ships as an **update to the same Play Store listing**.
- Talks to `https://dentistinindia.in`. Logins, data and alerts are the same as the website's.
- The website does not change. The app only uses new routes under `/api/app/`.

## Phased plan

| Phase | What dentists get | Rough time |
|---|---|---|
| **1 (this PR)** | Sign-in (mobile number code on WhatsApp/SMS, email code, Google), bottom tabs (Home, Cases, +, Clinic, Me), new Home (next patient, quick tiles, Following / All India feed), Cases with specialty chips, Clinic numbers, Me with profile and account. Opens instantly from the copy saved on the phone, with pull to refresh and loading placeholders. CI builds a test APK. | done |
| 2 | Case detail inside the app (photos full screen, comments, like, save, share), Post a case with camera and multi-photo, drafts that work offline, Ask colleagues / Ask DentistIn, Alerts screen, phone alerts (FCM) | about 3 weeks |
| 3 | Clinic tab in full: today's list, swipe Done / Move, accept booking requests, patient sheet (allergy first, dues, Start visit, Call, WhatsApp, Bill), walk-in, patients search | about 4 weeks |
| 4 | Visit, prescription and bill screens, store polish, signed Play Store build replaces the Capacitor app, iPhone build on TestFlight then App Store | about 4 weeks |

That's about 3 to 4 months to fully replace the current app. The Capacitor app stays live, unchanged, until phase 4, so the Play and Apple listings are never blocked.

### What is reused and what is new

Reused as is:
- Supabase accounts
- The login code senders (`/api/auth/email-otp/send`, `/api/auth/whatsapp-otp/send`) and the `email_otps` table
- `loadDentistHome` (the same data as the website's dentist home)
- FCM alerts (`src/lib/fcm.ts`, `dentist_app_tokens`)
- WhatsApp login switch `NEXT_PUBLIC_WHATSAPP_LOGIN_ENABLED`

New on the website: the routes under `/api/app/` only. The website sets a cookie, but the app gets a session token instead.
- `POST /api/app/auth/email`, `/api/app/auth/whatsapp`: check the code and return a session
- `POST /api/app/auth/google`: phone Google sign-in → session (profile email must match a dentist)
- `POST /api/app/auth/refresh`: keeps the dentist signed in
- `GET /api/app/home`: Home data plus today's next patient and unpaid total

Still to add in later phases:
- Phase 2: case detail, comments, like/save, post case with photo upload, alerts list, and a push-token route that accepts the app token
- Phase 3: today's appointments, appointment status, booking accept/move, patient summary, patient search, walk-in
- Phase 4: visits, prescriptions, invoices

## Test it (Android)

1. Open GitHub → **Actions** → **Native app** → latest green run → download **dentistin-native-apk**. Unzip it.
2. On the phone, **uninstall the old DentistIn test app** first. The two apps use the same id but different signing keys, so Android won't install one over the other.
3. Install `app-release.apk` (allow "install unknown apps" when asked).
4. Sign in with your mobile number (code on WhatsApp) or your email.

Sign-in only works once the `/api/app/` routes in this PR are live on dentistinindia.in, which happens when the PR is merged. They are new routes, so the website is not affected.

## Things that need Ashish

- **Google sign-in (optional):**
  1. In Google Cloud (the same project as the website's Google login), create an **OAuth client of type Android**: package `in.dentistinindia.app`, SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (test builds). Later, also add the Play upload key and Play app-signing key SHA-1s.
  2. In GitHub → Settings → Secrets and variables → Actions → **Variables**, add `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. This is the **Web** client id already set in Supabase → Auth → Google.

  Without these, the Google button stays hidden.
- **WhatsApp code:** works only when `NEXT_PUBLIC_WHATSAPP_LOGIN_ENABLED=true` in Vercel, the same as on the website.
- **iPhone / TestFlight (phase 4):** needs the Apple Developer enrolment to be approved, plus an App Store Connect API key added as GitHub secrets. Either an Expo (EAS) account or a macOS GitHub runner can do the build. Google sign-in on iPhone also needs an iOS OAuth client and its URL scheme in `app.config.ts`.
- **Play Store release (phase 4):** reuse the existing upload keystore secrets (`ANDROID_KEYSTORE_*`) so the update is accepted on the same listing.

## Developer notes

```bash
cd native-app
npm ci                 # .npmrc sets legacy-peer-deps
npx tsc --noEmit
npx expo start         # needs a development build (Google sign-in is a native module)
npx expo prebuild --platform android   # android/ is generated, never committed
```

- Expo SDK 57, Expo Router (routes in `src/app/`), tokens in `src/lib/theme.ts`.
- The session is stored in `expo-secure-store`. The Home data is cached in AsyncStorage, so the app opens instantly.
- Inline `StyleSheet` styles only, the same design tokens as the website (navy `#0F172A`, teal `#14B8A6` / `#0F766E`).
