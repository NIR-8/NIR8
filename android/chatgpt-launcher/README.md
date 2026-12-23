# NIR8 AI Launcher

A native Android home-screen replacement with a futuristic, low-distraction interface and one-tap handoff to the official ChatGPT app (or chatgpt.com if it is not installed).

## Status
Early development scaffold. The launcher activity, home screen, app drawer, and ChatGPT handoff are in place. This is not yet a signed release APK.

## Build
The project is built by the repository-level workflow at `.github/workflows/android-chatgpt-launcher.yml`.

Open this project in Android Studio with JDK 17 and Android SDK 35, then run:
```bash
./gradlew assembleDebug
```

The GitHub Actions workflow builds a debug APK and uploads it as an artifact.

## Install and select
Install the APK, then choose **NIR8 AI Launcher** under Android Settings → Apps → Default apps → Home app. The exact menu label can vary by device.

## Privacy
No ChatGPT API key is embedded. The launcher opens the official ChatGPT Android app when installed, otherwise it opens https://chatgpt.com. ChatGPT account access and voice features remain governed by the official ChatGPT app/site.
