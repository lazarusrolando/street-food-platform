# Android Studio Development Setup

This project is configured for **bare workflow** React Native development using Android Studio directly (not Expo managed workflow).

## Prerequisites

- Android Studio (latest stable version)
- JDK 17 or later
- Node.js 18+ and npm/yarn
- Google Maps API Key (for Map screen)

## Initial Setup

### 1. Install Dependencies
```bash
cd apps/mobile
npm install
```

### 2. Configure Google Maps API Key
Edit `android/local.properties` and add your actual Google Maps API key:
```properties
MAPS_API_KEY=your_actual_android_maps_api_key_here
```

**To get a Google Maps API Key:**
1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Create a new project or select existing one
3. Enable **Maps SDK for Android**
4. Create credentials → API Key
5. Restrict the key to Android apps with package name: `in.nammasaapadu.app`

### 3. Open in Android Studio
1. Open Android Studio
2. Select "Open" → Navigate to `apps/mobile/android` folder
3. Wait for Gradle sync to complete

### 4. Run the App
- **Debug build:** Click the green Play button or run `./gradlew installDebug` from `android/` folder
- **Release build:** `./gradlew assembleRelease` (requires signing config)

## Development Workflow

### Metro Bundler (Required for JS changes)
```bash
# From apps/mobile directory
npx expo start --dev-client
# Or for bare workflow:
npx react-native start
```

### Building from Command Line
```bash
cd apps/mobile/android
./gradlew installDebug    # Debug APK
./gradlew assembleRelease # Release AAB/APK
```

### Running on Device/Emulator
1. Connect Android device via USB (with USB debugging enabled) OR create an AVD in Android Studio
2. Run `./gradlew installDebug` from `android/` folder
3. App will be installed and launched

## Project Structure

```
apps/mobile/
├── android/                 # Android Studio project (native code)
│   ├── app/
│   │   ├── src/main/
│   │   │   ├── java/in/nammasaapadu/app/
│   │   │   │   ├── MainApplication.kt
│   │   │   │   └── MainActivity.kt
│   │   │   ├── AndroidManifest.xml
│   │   │   └── res/
│   │   └── build.gradle     # App-level Gradle config
│   ├── build.gradle         # Project-level Gradle config
│   ├── settings.gradle      # Gradle settings
│   ├── gradle.properties    # Gradle properties
│   └── local.properties     # Local config (API keys, SDK path) - GITIGNORED
├── src/                     # React Native source code
├── app.config.ts            # Expo config (iOS only now)
└── package.json
```

## Key Configuration Files

### `android/app/build.gradle`
- Google Maps dependencies added:
  - `com.google.android.gms:play-services-maps:18.2.0`
  - `com.google.android.gms:play-services-location:21.2.0`
- Manifest placeholder for API key injection from `local.properties`

### `android/app/src/main/AndroidManifest.xml`
- Google Maps API key meta-data
- Location permissions (COARSE, FINE, BACKGROUND)
- Cleartext traffic enabled for local development

### `android/local.properties` (GITIGNORED)
- SDK path
- `MAPS_API_KEY` - Your Google Maps API key

## Troubleshooting

### Map Screen Crashes
- Ensure `MAPS_API_KEY` is set in `android/local.properties`
- Verify the API key is valid and has Maps SDK for Android enabled
- Check package name restriction matches `in.nammasaapadu.app`

### Gradle Sync Fails
- Ensure JDK 17+ is configured in Android Studio (File → Settings → Build → Gradle → Gradle JDK)
- Try `File → Invalidate Caches / Restart`

### Metro Connection Issues
- For physical device: Ensure device and computer are on same network
- Use `adb reverse tcp:8081 tcp:8081` for USB debugging
- Check `android:usesCleartextTraffic="true"` in manifest for HTTP localhost

### "Unknown interaction" / Map not loading
- Verify Google Play Services is installed on device/emulator
- Check logcat for `Google Maps Android API` errors

## Building for Production

1. Generate a signing keystore:
   ```bash
   keytool -genkey -v -keystore my-release-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias my-key-alias
   ```

2. Configure signing in `android/app/build.gradle`:
   ```groovy
   signingConfigs {
       release {
           storeFile file('my-release-key.jks')
           storePassword 'your-store-password'
           keyAlias 'my-key-alias'
           keyPassword 'your-key-password'
       }
   }
   ```

3. Build release:
   ```bash
   cd android
   ./gradlew bundleRelease
   ```

Output: `android/app/build/outputs/bundle/release/app-release.aab`

## Useful Commands

```bash
# Clean build
cd android && ./gradlew clean

# List all tasks
./gradlew tasks

# Install debug on all connected devices
./gradlew installDebug

# Uninstall app
adb uninstall in.nammasaapadu.app

# View logs
adb logcat | grep -i "nammasaapadu\|reactnative\|googlemaps"
```