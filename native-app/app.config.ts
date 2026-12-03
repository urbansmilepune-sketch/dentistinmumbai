// DentistIn for Dentists: the React Native app (Dec 2026).
// Same package id as the Capacitor app in mobile/, so when this one is ready
// it ships as an update to the same Play Store listing.
import type { ExpoConfig } from 'expo/config'

const versionCode = Number(process.env.APP_VERSION_CODE || 1)

const config: ExpoConfig = {
  name: 'DentistIn',
  slug: 'dentistin',
  scheme: 'dentistin',
  version: process.env.APP_VERSION_NAME || '2.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#F1F5F9',
  ios: {
    bundleIdentifier: 'in.dentistinindia.app',
    supportsTablet: false,
  },
  android: {
    package: 'in.dentistinindia.app',
    versionCode,
    adaptiveIcon: {
      backgroundColor: '#0F172A',
      foregroundImage: './assets/android-icon-foreground.png',
    },
    predictiveBackGestureEnabled: false,
    // Not needed, and Play asks questions about them.
    blockedPermissions: [
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-image',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 120, backgroundColor: '#0F172A' }],
    '@react-native-google-signin/google-signin',
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL || 'https://dentistinindia.in',
  },
}

export default config
