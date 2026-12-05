# Expo OTA and version information

The Android app includes `expo-updates` and a separate Settings screen. Install the release APK once to enable updates. Expo Go cannot run the native telephone module.

Settings shows the native version (`0.2.0`), Android build/versionCode (`3`), OTA sequence, the authoritative Expo update UUID, channel, native runtime fingerprint and creation date. A fresh APK shows **OTA 0 · bundled with APK**. A downloaded update shows the human sequence from `apps/mobile/src/release.ts` plus its unique UUID. Increment that sequence with each published release. The UUID, rather than a fabricated sequential counter, identifies the exact installed OTA.

## Publishing

Use Node 24 and the Expo account already linked to the project:

```sh
cd apps/mobile
npx eas-cli@latest update --channel preview --platform android --environment preview --message "Describe the visible change"
```

Preview and production are separate channels. Publish to preview, test on the S25 FE, then publish the reviewed change to production when a production build exists. The native fingerprint policy prevents an update targeting changed native code from being offered to an incompatible APK.

Background images, React screens, colours and JavaScript can ship over the air. Put an image in `apps/mobile/assets`, reference it with a static `require`, and publish; Expo includes referenced assets in the update. Website changes require rebuilding/deploying Hosting independently.

Android manifest permissions, Kotlin call/audio code, native dependencies, SDK changes and bootstrap changes require a new APK. OTA cannot add native modules or unlock new Android permissions.

## On-device test

1. Install and open the APK. Check version/build and OTA 0 in Settings.
2. Publish a JavaScript-only change to preview, with an incremented OTA sequence and a clear release label.
3. In Settings choose **Check for updates**, then **Download update**.
4. Verify applying is blocked while the agent is running or a call is active. Finish the call, stop the agent, then choose **Apply downloaded update**.
5. Confirm the new background/label, OTA sequence and UUID after reload. Version and native build should stay the same.
6. Reopen the console and restart the agent. Launch checks can download compatible changes for the next app start; an active call is never automatically reloaded.

OTA delivery is configured in source. Successful update installation must still be verified on the physical APK; a published update alone is not that proof.

## Current delivery

Build 3 has completed and installed on Samsung. The Allo/guided-setup UI has loaded as an Expo Go preview on the S25 FE. Direct Wi-Fi download failed, so the development preview uses `adb -P 5039 -s 192.168.1.11:34287 reverse tcp:8088 tcp:8088` and `exp://127.0.0.1:8088`. This transport is only for the development preview; installed APK OTA delivery uses Expo’s HTTPS service. Publication is held until the owner reviews it and gives the requested go-ahead. OTA sequence 1 is reserved in source; it is not evidence that an update has been published or installed. The current UI was checked with `eas fingerprint:generate --build-profile preview --platform android --json` and matches build 3: `6e45ef1d41bf8b9e001cbb09f290570f8316d530`. Recheck after further changes before publishing. No Skia or other native module has been added for this UI update.
