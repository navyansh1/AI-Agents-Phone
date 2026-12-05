# Installation

## Recommended phone

Start with the **Samsung Galaxy S25 FE**. The connected unit has Android 17/API 37 and arm64-v8a, which match the current Expo SDK 58 toolchain. Its audio policy exposes the required telephony routes. Keep the Realme 2 Pro for later comparison: its original Android 8.1 software, much older security support and aggressive OEM background restrictions make it a less attractive always-connected appliance. Do not root either phone for this prototype. ADB is enough for the experimental route, subject to the real call test.

## Firebase workspace

The dedicated project is `linekeeper-navy-20261205`, created under the Google account that owns Vedic Flow and BillSonic. Email/password Authentication is enabled. Firestore is in Mumbai (`asia-south1`). Rules restrict each workspace to its Firebase UID. The dashboard is hosted at https://linekeeper.web.app.

1. Open the dashboard, choose **Connect workspace → Create a workspace**, and use an email and a strong password. There is no separate login page.
2. Use the same credentials in the Android app. Firebase/GCloud account login is separate from this application workspace login.
3. Obtain a Gemini API key from your Google AI Studio project with access to the selected Live model. Enter it **on the phone**, not into the dashboard or source code.

The repository contains public Firebase app identifiers. It does not contain your Gemini credentials or the active Firebase client key. Local builds read ignored `config/firebase.local.json` (or `FIREBASE_API_KEY`) and generate `/firebase-config.json` for Hosting. The key remains public to browser clients and is restricted to Firebase APIs; rules provide data isolation. Android fetches that config over HTTPS when saving settings and uses its separately registered Android app ID.

## APK and Android setup

1. [Download the completed preview APK](https://expo.dev/artifacts/eas/SFmBdZODQMx5TNpYsaxfe_191UOYZYII6gJDCQO8e0c.apk), version 0.2.0 / build 3. Build command: `cd apps/mobile && npx eas-cli build -p android --profile preview`.
2. Install the APK (or use `adb install -r /absolute/path/to/file.apk`). Open Linekeeper.
3. The embedded APK has the earlier single-page setup. After the reviewed UI OTA, choose **Set up Linekeeper** and follow Workspace → Receptionist → Calling rules → Android access. Language, limits, calling hours, SIM and voice use dropdowns. Advanced model/device choices stay collapsed. Add full international test numbers to the outgoing allowlist. For India, use `+91` and all 10 digits.
4. Open **Settings → Android permissions** and grant the required permissions. Under **Calling & background access**, set the default Phone app, enable full-screen call notifications and review battery access. Return from Android settings to refresh the status automatically. You can also see app version, native build and OTA details here.
5. Battery settings → Linekeeper → Unrestricted. Samsung Settings → Battery → Background usage limits → Never sleeping apps → add Linekeeper. Leave background data enabled. Keep Wi-Fi/mobile data connected during SIM calls; test whether BSNL maintains data during a voice call. Wi-Fi is recommended initially.
6. Enable USB debugging or pair wireless ADB while on the same trusted Wi-Fi network. Wireless pairing uses the **pairing port** and a temporary six-digit code; the connection screen shows a different **connection port**.
7. Run `npm run bridge` while the phone is connected. Then open **Test call audio → Check audio helper** in the redesigned app (the embedded APK says **Check ADB audio helper**). With a nondefault ADB server, set `ADB_SERVER_PORT=5039` before running the script.
8. Tap **Start agent**. Confirm the device appears on the dashboard.
9. Run the qualification procedure in [TESTING.md](TESTING.md). Confirm both audio directions only if both really passed. Enable auto-answer afterward if wanted.

The shell helper stays on the phone after disconnecting the computer. It is **not persistent across reboot**. Re-run it after a phone reboot or APK update. After force-stop, reopen the app and start the service. The boot receiver only posts a reminder, respecting Android's foreground-service restrictions.

## Keep the laptop cool

Use EAS cloud for Android builds. Local `npm run android:build` is optional and downloads/compiles Android native dependencies, which can use substantial CPU and memory. Ordinary dashboard development and TypeScript checks are much lighter.

## Production work still required

Replace internal test signing with managed production signing, audit the shell-only bootstrap provider and local audio protocol, qualify every device build and carrier, validate lock-screen call notifications, set data retention/deletion, monitor Firestore usage and model costs, add stronger owner/device enrollment and App Check as appropriate, and arrange an operator-approved commercial calling route before promotional campaigns.
