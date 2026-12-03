# DentistIn for Dentists: React Native app

This is the new native app for dentists, built with Expo (React Native). It replaces the Capacitor wrapper in `mobile/` once it can do everything the wrapper does. Ashish chose this option on 2 Dec 2026, and the design follows the v2 mockup (https://claude.ai/artifact/P2dKSRgcgHzSZvCSG5927t).

- Package id: `in.dentistinindia.app`. It is the same as the Capacitor app, so this app ships as an **update to the same Play Store listing**.
- Talks to `https://dentistinindia.in`. Logins, data and alerts are the same as the website's.
- The website does not change. The app only uses new routes under `/api/app/`.

## Phased plan

| Phase | What dentists get | Rough time |
|---|---|---|
| **1** | Sign-in (mobile number code on WhatsApp/SMS, email code, Google), bottom tabs (Home, Cases, +, Clinic, Me), new Home (next patient, quick tiles, Following / All India feed), Cases with specialty chips, Clinic numbers, Me with profile and account. Opens instantly from the copy saved on the phone, with pull to refresh and loading placeholders. CI builds a test APK. | done |
| **2 (this PR)** | Case screen inside the app (photos full screen, replies and answers, helpful, like, save, share, follow), Post a case with camera and up to 12 photos, drafts saved on the phone that work offline, Ask colleagues (WhatsApp, up to 3), Ask DentistIn with sources, Alerts screen, phone notifications that open the right screen | done |
| 3 (built, testing) | Clinic tab in full: today's list, swipe Done / Move, accept booking requests, patient sheet (allergy first, dues, Start visit, Call, WhatsApp, Bill), walk-in, patients search | about 4 weeks |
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

Phase 2 (Dec 2026):
- `src/lib/supabase/server.ts` now also accepts the app's session token, but only when the request carries `X-DentistIn-App: native` plus `Authorization: Bearer …`. So the existing routes for like, save, comments, helpful, follow, photo upload, post case, alerts, Ask DentistIn, Ask colleagues and `/api/app/push-token` work for the app unchanged. Cron routes (which send `Bearer CRON_SECRET` without that header) and the website (cookies) behave as before.
- `GET /api/app/cases/[id]`: one case for the app (id or readable slug), same access rules as the website case page.
- `GET /api/app/ask/[id]`: an Ask DentistIn answer.
- Phone notifications: CI writes `google-services.json` from the existing `GOOGLE_SERVICES_JSON` secret. The website already sends alerts to `dentist_app_tokens`.

Phase 3, first part (Dec 2026):
- `GET /api/app/clinic?date=YYYY-MM-DD`: a day's appointments plus booking requests waiting, from the appointments table only.
- Status changes (Accept, Done, No-show, Cancel) use the existing `PATCH /api/dentist/appointments/[id]`, so patients get the same messages as from the dashboard.

Phase 3, second part (Dec 2026). Patient data is read the same way as the dashboard: through the dentist's own sign-in (Supabase RLS, `appClinicClient()` in `src/lib/appApi.ts`), never the service key, and every query is also scoped to the dentist's id.
- `/api/app/clinic` also returns the day's free times (clinic hours, same rule as the booking page) and each appointment's patient id.
- Move to another time: `move.tsx` saves through `PATCH /api/dentist/appointments/[id]` with `status: 'confirmed'`, so the patient gets the new time.
- `GET /api/app/patients?q=` (search) and `GET /api/app/patients/[id]` (patient file: allergies, medicines, history, dues, upcoming, visits, bills).
- `GET/POST /api/app/walkin`: add a walk-in or phone booking (finds the patient by mobile or adds them); the app then calls `/api/dentist/appointments/[id]/notify` for the WhatsApp confirmation.
- `GET /api/app/bills` and `POST /api/app/bills/[id]`: unpaid bills, Mark paid (cash / UPI / card / bank) or back to unpaid, and a WhatsApp payment reminder.

Still to add in later phases:
- Phase 4: start a visit, prescriptions, making new bills, store release

## Test it (Android)

1. Open GitHub → **Actions** → **Native app** → latest green run → download **dentistin-native-apk**. Unzip it.
2. On the phone, **uninstall the old DentistIn test app** first. The two apps use the same id but different signing keys, so Android won't install one over the other.
3. Install `app-release.apk` (allow "install unknown apps" when asked).
4. Sign in with your mobile number (code on WhatsApp) or your email.

Sign-in only works once the `/api/app/` routes in this PR are live on dentistinindia.in, which happens when the PR is merged. They are new routes, so the website is not affected.

## Test phase 2 (Android)

Install the newest **dentistin-native-apk** the same way as above (uninstall the old one first if Android refuses).
1. Allow notifications when asked.
2. Home: tap a case. Photos open full screen and swipe. Like, save, share, follow, and reply (verified dentists).
3. Tap **+ → Post a case**. Take a photo with the camera, add 2 from the gallery, tap a photo to mark it After or X-ray, fill title, specialty and consent, post.
4. Turn on flight mode, start another case, go back. Open **+ → Drafts**: it is there. Turn flight mode off and post it.
5. **+ → Ask DentistIn**: ask a question, see the answer with sources.
6. On your own case: **Ask colleagues for an opinion**, pick a dentist, send.
7. Bell on Home: alerts list. On the website, use Dashboard → Phone alerts → Send test: the alert arrives on the phone.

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
