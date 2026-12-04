// DentistIN: the React Native dentist app (Dec 2026). Store + home-screen name chosen by Ashish 4 Dec 2026.
// Same package id as the Capacitor app in mobile/, so when this one is ready
// it ships as an update to the same Play Store listing.
import type { ExpoConfig } from 'expo/config'

const versionCode = Number(process.env.APP_VERSION_CODE || 1)
// Firebase settings for phone alerts. CI writes ./google-services.json from
// the GOOGLE_SERVICES_JSON secret (same Firebase project as the old app) and
// sets GOOGLE_SERVICES_FILE. Without it the app still builds; alerts stay off.
const googleServicesFile = process.env.GOOGLE_SERVICES_FILE || undefined

const config: ExpoConfig = {
  name: 'DentistIN',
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
    googleServicesFile,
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
    './plugins/withUploadSigning',
    'expo-router',
    'expo-secure-store',
    'expo-image',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 120, backgroundColor: '#0F172A' }],
    '@react-native-google-signin/google-signin',
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#0F766E', defaultChannel: 'default' }],
    ['expo-image-picker', {
      photosPermission: 'DentistIn uses your photos to add case pictures and X-rays.',
      cameraPermission: 'DentistIn uses the camera to take case photos.',
      microphonePermission: false,
    }],
  ],
  extra: {
    pushReady: !!googleServicesFile,
    apiUrl: process.env.EXPO_PUBLIC_API_URL || 'https://dentistinindia.in',
  },
}

export default config
