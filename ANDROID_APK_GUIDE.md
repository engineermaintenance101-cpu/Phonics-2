# PHONICS MASTER – Android APK Build & Installation Guide

This project is fully configured as a **Capacitor 7 Android Application** with all existing features, Bengali UI, 44 phonemes, 880 practice words, live pronunciation scan ring, dark/light mode, and local progress persistence preserved.

> **Important Note:** The Google AI Studio Linux container does not include Java JDK or the Android SDK, so the binary `.apk` file could not be compiled directly inside this workspace. The complete Android project (`android/`), custom icons, splash screens, permissions, debug/release Gradle configs, and an automated GitHub Actions APK builder are all ready to compile.

---

## Project Configuration Summary

- **App Name:** `PHONICS MASTER`
- **Package ID:** `com.phonicsmaster.bengali`
- **Version:** `1.0.0` (`versionCode: 1`)
- **Min Android Version:** Android 6.0 (API 23)
- **Target Android Version:** Android 15 (API 35)
- **Capacitor Version:** v7 (`@capacitor/app`, `@capacitor/network`, `@capacitor/splash-screen`, `@capacitor/status-bar`)
- **Permissions Configured:** `INTERNET`, `ACCESS_NETWORK_STATE`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, plus Android 11+ TTS & Speech Recognition `<queries>`
- **Native Features Added:**
  - Custom app icon (`mdpi`–`xxxhdpi`, round & adaptive foreground)
  - Custom portrait & landscape splash screens (`#0F766E`)
  - Hardware Back button navigation (returns to Dashboard from any lesson/test, exits from Dashboard)
  - Status bar color sync with Light / Dark mode
  - Runtime microphone permission bridge in `MainActivity.java`
  - Offline connectivity detection banner (all 44 lessons, 880 words, quizzes, and local progress work offline!)

---

## Option A: Build & Download the APK Easily via GitHub Actions (No Android Studio Needed)

1. Push/export this project to a GitHub repository.
2. Open your repository on GitHub and click the **Actions** tab.
3. Select **Build Android APK** and click **Run workflow** (it also runs automatically on push to `main`).
4. Wait ~2–3 minutes for the build to finish.
5. Under **Artifacts**, download **`PhonicsMaster-Debug-APK`** and unzip it to get **`PhonicsMaster-v1.0.0-debug.apk`**.

*(Optional for a signed Release APK:)* Add these GitHub Repository Secrets:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

---

## Option B: Build Locally Using Android Studio or Command Line

### Prerequisites
- Node.js 20 or 22 LTS
- Java JDK 21
- Android Studio (with Android SDK API 35 installed)

### 1. Build Debug APK (for direct testing on your phone)
```bash
npm install
npm run build:android
cd android
./gradlew assembleDebug
```
Output APK:
```
android/app/build/outputs/apk/debug/PhonicsMaster-v1.0.0-debug.apk
```
*(On Windows PowerShell/CMD, run `gradlew.bat assembleDebug`.)*

### 2. Build Signed Release APK (for distribution / Play Store)
First generate a signing keystore (keep it safe & private):
```bash
keytool -genkey -v -keystore android/app/release.keystore -alias phonicsmaster -keyalg RSA -keysize 2048 -validity 10000
```
Copy `android/keystore.properties.example` to `android/keystore.properties` and fill in your passwords. Then run:
```bash
npm run build:android
cd android
./gradlew assembleRelease
```
Output APK:
```
android/app/build/outputs/apk/release/PhonicsMaster-v1.0.0-release.apk
```

### 3. Open in Android Studio
```bash
npm run cap:open
```
Then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

---

## Installing the APK on Your Android Phone

1. Transfer `PhonicsMaster-v1.0.0-debug.apk` (or release APK) to your phone.
2. Tap the `.apk` file in your **Files / Downloads** app.
3. If prompted, tap **Settings → Allow from this source** for your browser or file manager.
4. Tap **Install**, then **Open**.
5. When using voice pronunciation practice for the first time, tap **Allow** for Microphone permission.

---

## Optional: Connecting "AI গভীর যাচাই" (Online AI Pronunciation Check)

All lessons, 880 words, quizzes, daily tests, TTS audio, and live speech recognition work inside the APK directly. If you also want the optional server-side **"AI গভীর যাচাই"** button to work from the installed APK, host the Express server (`server.ts`) and build with:
```bash
VITE_API_BASE_URL=https://your-hosted-server-url.com npm run build:android
```
Or set `VITE_API_BASE_URL` as a GitHub Repository Variable before running the Actions workflow.

---

## Generating Future APK Updates

1. Update your web code or lessons inside `src/`.
2. Increment `versionCode` (e.g., `1` → `2`) and `versionName` (e.g., `"1.0.0"` → `"1.1.0"`) in `android/app/build.gradle`.
3. Rebuild and sync:
   ```bash
   npm run build:android
   ```
4. Re-run `./gradlew assembleDebug` (or `assembleRelease`) — or push to `main` to trigger GitHub Actions.
