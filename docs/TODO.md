# Pending work

Updated 5 December 2026. Checked items mean observed completion. A source implementation is not proof of a real call passing.

## Current UI delivery

- [x] Cloud APK built: version 0.2.0, Android build 3.
- [x] APK integrity checked and ADB installation/launch succeeded on the Samsung S25 FE.
- [x] Mobile redesign implemented: four centered setup pages, fixed progress dots, content fades, bottom navigation, dropdown sheets, optional instructions/advanced sheets, compact home and Settings.
- [x] Rounded Allo assets bundled for app/web with the SIL Open Font License retained.
- [x] Added Kubai icons, FeralUI Mint sky colours and the free Hazeglow web renderer; native gradient animation adds no native dependency.
- [x] Reused owner Refero patterns for pills, selection sheets, error pop-ups and quiet confirmation toasts.
- [x] Expo Go UI preview implemented with calling, credentials saving and device controls disabled.
- [x] Preview loaded on the physical S25 FE; workspace and Android-access onboarding pages observed with Allo and progress dots. Direct LAN download failed; ADB reverse transport worked.
- [x] Simplified dashboard implemented: Calls, Tasks, Devices, Settings; optional workspace panel; explicit sample data; CSV import inside Tasks.
- [x] Exact Firebase site `linekeeper.web.app` created and added to Auth’s authorized domains.
- [x] Verified canonical dashboard in Safari Personal: empty default, explicit sample data, failed-call filter (2/4), call details/transcript, Tasks CSV placement, connection modal/Escape and disabled settings save in preview.
- [ ] Complete small-screen browser layout and keyboard-only drawer review.
- [x] Owner reviewed the Samsung preview and explicitly approved OTA publication.
- [x] Current UI fingerprint matches build 3: `6e45ef1d41bf8b9e001cbb09f290570f8316d530`.
- [x] OTA 6: longer fades, layout animation and chevron rotation for expanding sections. OTA 7: tester allowlist and auto-answer pre-filled.
- [x] Published the approved UI to preview; OTA 3 added stronger haze, larger icons and thin clear borders. OTA 4 set 90% field backgrounds and receptionist defaults. OTA 5 added the solar-flare gradient, wordmark-only branding and keyboard-safe forms.
- [x] Solar-flare dashboard deployed to linekeeper.web.app.
- [ ] Download/apply OTA 5 on Samsung; verify the gradient and keyboard fix; verify version/build remain 0.2.0/3 and OTA sequence/UUID change.
- [ ] Confirm an active agent/call blocks manual reload.

OTA publication is approved and complete. Installation must be verified in the custom APK; Expo Go is a separate UI preview, not a SIM agent.

## Phone acceptance

- [x] Created the workspace account and a dedicated Gemini-only restricted key in private local configuration.
- [x] Verified Gemini 3.8 Live accepts an authenticated WebSocket setup (no SIM conversation started).
- [x] Saved the private workspace credentials and Gemini key on the APK.
- [x] Firebase pay-as-you-go billing verified.
- [ ] Verify Gemini paid-tier access and quotas; Firebase billing alone does not guarantee them.
- [x] Found default-phone cause: ROLE_DIALER needs a DIAL filter without data as well as `tel:`; added for build 4.
- [x] Build 4 unattended fixes: START_STICKY agent, partial wake lock while running, Firebase sign-in retry with backoff, incoming calls restart a killed agent, direct battery-exemption prompt.
- [ ] Install build 4 and confirm the Default Phone app prompt now lists Linekeeper.
- [ ] Samsung: set Linekeeper to "Never sleeping apps" (Battery → Background usage limits); this is a manual OEM setting.
- [ ] After reboot the ADB audio helper must be restarted from a computer. Evaluate on-device wireless-debugging self-start (Shizuku-style) to remove this.
- [ ] Grant runtime permissions, choose Linekeeper as default Phone app, allow full-screen calls and unrestricted battery access.
- [ ] Bootstrap the authenticated ADB audio helper for the installed APK.
- [x] SIM greeting playback and echo fix confirmed by the remote listener (standalone probe).
- [ ] Make a full Gemini conversation to the authorized tester **+91 9884116525**; verify downlink transcription, uplink speech and no echo.
- [ ] Check English/Tamil and a language switch during one call.
- [ ] Check transcript order, timestamps, summary, call outcome and dashboard counts against the actual call.
- [ ] Run incoming-call and outgoing-call tests while locked and charging.
- [ ] Test network loss, busy/no answer, remote hang-up, interrupted model session and bounded retries.
- [ ] Verify sustained operation with the computer disconnected; then test force-stop/reboot recovery. Restarting the helper after reboot remains manual.

## Requested functionality still to implement

- [ ] Caller-requested human escalation: model tool, configured human number, explicit handoff state and failure fallback.
- [ ] Add/hold/merge carrier conference when supported. Current runtime rejects second calls and must be changed carefully. BSNL conference support requires a real three-phone test; do not call it a completed transfer.
- [ ] Add phone-visible call history/task status if needed beyond the existing browser dashboard.
- [ ] Qualify MCP owner/device enrollment and remote connector deployment; current adapter is desktop stdio. Siri integration is future work.
- [ ] Evaluate the requested `react-native-screen-transitions`/Skia shader technique in a separate native build. Current APK has neither Skia nor Reanimated; its OTA uses the existing native Animated module and Expo Router fades, with a fixed onboarding frame.

## Before production use

- [ ] Managed production signing and stronger device enrollment.
- [ ] Security review of shell bootstrap/audio protocol; verify client key restrictions, owner rules and App Check where appropriate.
- [ ] Data retention/deletion, access auditing, model/Firestore cost limits and operational monitoring.
- [ ] Carrier-approved commercial calling arrangement for promotional use. A personal retail SIM is not the production marketing route.
- [ ] Device/OS/carrier qualification matrix, including whether the older Realme can support the chosen Expo runtime and audio route.

## Verified hardware evidence

Standalone SIM audio injection produced a clear greeting; the tester confirmed physical-mic muting removed the echo. That evidence predates APK installation and does not mark the full Gemini or lock-screen tests complete. See [hardware qualification](../artifacts/hardware-qualification.json) and [build metadata](../artifacts/android-build.json).
