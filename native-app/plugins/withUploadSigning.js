// Signs the Play Store bundle with DentistIn's upload key (the same key as the
// old app in mobile/, so this app ships as an update to the same listing).
// Only when Gradle is run with -PuploadSigning=true and the CI secrets are set
// (ANDROID_KEYSTORE_FILE, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS,
// ANDROID_KEY_PASSWORD). The test APK keeps the standard debug key.
const { withAppBuildGradle } = require('@expo/config-plugins')

const RELEASE_CONFIG = `
        upload {
            if (System.getenv("ANDROID_KEYSTORE_FILE")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_FILE"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }`

module.exports = function withUploadSigning(config) {
  return withAppBuildGradle(config, cfg => {
    let g = cfg.modResults.contents
    if (g.includes('uploadSigning')) return cfg
    g = g.replace(/signingConfigs\s*\{/, m => `${m}${RELEASE_CONFIG}`)
    // Point the release build type at the upload key when asked to.
    g = g.replace(/(release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/, (_m, head) =>
      `${head}signingConfig (project.hasProperty('uploadSigning') ? signingConfigs.upload : signingConfigs.debug)`)
    if (!g.includes('signingConfigs.upload')) throw new Error('withUploadSigning: could not find the release signingConfig in app/build.gradle')
    cfg.modResults.contents = g
    return cfg
  })
}
