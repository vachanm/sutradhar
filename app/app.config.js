// Dynamic Expo config: app.json + values that must not live in git.
// GOOGLE_MAPS_ANDROID_API_KEY comes from an EAS environment variable at build time
// (Expo Go needs no key). See README → "Android APK".
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? '' }],
  ],
});
