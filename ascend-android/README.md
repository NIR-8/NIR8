# NIR8 ASCEND (Android)

A Device Owner / lock-task focus app. Package: `com.nir8.ascend`.

## Important limitations

- Device Owner provisioning requires a clean device (factory reset) and ADB access during initial setup. Back up data first.
- Browser detection uses Android Usage Access and detects Opera / Microsoft Edge app foreground events. Android does not expose a reliable general-purpose signal for another browser's private/incognito tab specifically.
- The 1 km run uses GPS fixes and movement plausibility checks; it is not tamper-proof anti-spoofing and must not be used when ill, injured, or unsafe.
- A user-visible emergency recovery button is intentionally included. This app does not disable emergency calling.
- Realme firmware may apply additional battery/background restrictions. Allow ASCEND to run unrestricted in battery settings and test after provisioning.

## Build

```sh
gradle --project-dir ascend-android --no-daemon :app:assembleDebug
```

## First-time provisioning (after backup and factory reset)

1. Complete the initial device setup without adding a Google account yet.
2. Enable Developer options and USB debugging.
3. Install the APK: `adb install app-debug.apk`
4. Assign Device Owner: `adb shell dpm set-device-owner com.nir8.ascend/.AscendAdminReceiver`
5. Open ASCEND. Choose exactly one installed UPI app, grant Usage Access, and set ASCEND as the persistent Home app.
6. Start protection monitoring. Grant precise location permission when prompted.
7. Test phone calling, incoming calls, the chosen UPI app, emergency recovery, and the 1 km GPS challenge before relying on strict mode.
8. Add ASCEND to the phone's unrestricted battery/background list.

If the Device Owner command fails, do not attempt repeated resets. Check that no Google account or other account was added before provisioning and consult the device administrator state first.

## Strict mode

Only ASCEND, the selected UPI app, and resolved phone / telecom system packages are placed on the lock-task allowlist. All other apps are unavailable while lock task is active. Browser triggers currently include Opera and Microsoft Edge package IDs.

Emergency recovery exits lock task immediately. Keep it available for injury, illness, GPS failure, device malfunction, and urgent access.
