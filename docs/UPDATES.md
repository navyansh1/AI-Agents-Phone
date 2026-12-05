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

Build 3 is installed on the Samsung. The owner approved the revised UI after reviewing Expo Go screenshots. OTA 3 is published on preview; see [release metadata](../artifacts/ota-updates.json). Runtime fingerprint remains `6e45ef1d41bf8b9e001cbb09f290570f8316d530`, matching the APK. No native module was added. OTA 1 introduced the revised setup; OTA 2 refined borders/icons; OTA 3 adds the stronger screen/sheet haze and final layout/opacity changes. Installation verification is tracked in the release metadata and pending list.
