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
    // Same number as Android's version code (1000 + CI run number).
    buildNumber: String(versionCode),
    supportsTablet: false,
    infoPlist: {
      // Only standard HTTPS: no export-compliance question on each upload.
      ITSAppUsesNonExemptEncryption: false,
    },
    // Apple's privacy manifest: no tracking, and the standard reasons for the
    // system APIs that React Native and AsyncStorage use.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
      ],
    },
  },
  android: {
    package: 'in.dentistinindia.app',
    versionCode,
    googleServicesFile,
    adaptiveIcon: {
      backgroundColor: '#1877F2',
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
    // No Face ID in the app: Apple rejects an unused, vague permission text.
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-image',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 120, backgroundColor: '#1877F2' }],
    '@react-native-google-signin/google-signin',
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#1877F2', defaultChannel: 'default', mode: 'production' }],
    ['expo-image-picker', {
      photosPermission: 'dentistIN uses your photos to add case pictures and X-rays.',
      cameraPermission: 'dentistIN uses the camera to take case photos.',
      microphonePermission: false,
    }],
  ],
  extra: {
    pushReady: !!googleServicesFile,
    apiUrl: process.env.EXPO_PUBLIC_API_URL || 'https://dentistinindia.in',
  },
}

export default config
