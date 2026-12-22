import Constants from 'expo-constants'
import { Platform } from 'react-native'

export const API_URL: string = (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ?? 'https://dentistinindia.in'

/** Google sign-in shows only when the web client id is built in. */
export const GOOGLE_WEB_CLIENT_ID: string = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? ''

export function webUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path
  return `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`
}

// iPhone App Store rules (22 Dec 2026), iPhone only; Android is unchanged:
// - Google sign-in would also require Sign in with Apple (rule 4.8), so the
//   iPhone app offers mobile and email codes only.
// - Ask dentistIN stays off on iPhone until the AI credit is confirmed, so a
//   reviewer can't hit a failing feature (rule 2.1).
// - Paid Featured event listings aren't mentioned on iPhone (rule 3.1.1).
export const IS_IOS = Platform.OS === 'ios'
export const GOOGLE_SIGNIN_ON = !!GOOGLE_WEB_CLIENT_ID && !IS_IOS
export const ASK_DENTISTIN_ON = !IS_IOS
