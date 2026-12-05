# Linekeeper — AI Agents Phone

An Expo / React Native Android phone agent, with a native Kotlin call runtime, Gemini Live streaming, a React dashboard, Firebase Authentication/Firestore/Hosting, and an MCP bridge.

**Dashboard:** https://linekeeper.web.app
**Expo project:** https://expo.dev/accounts/navycodesvibrance/projects/linekeeper

## Status

This is a development prototype. The dashboard is deployed; TypeScript checks, mobile lint, six core tests and the web production build pass. Android version 0.2.0 / build 3 completed in EAS cloud and installed successfully on the Samsung by ADB. Full Gemini calling and lock-screen acceptance are still pending. The approved UI is published to Expo preview as OTA 5; on-device installation is not yet verified. Samsung currently rejects Linekeeper as the default Phone app, which blocks a full AI-call test; this may need a new APK. Stock Android does not give a normal app access to cellular call audio. This project therefore includes an **experimental, authenticated, ADB-launched shell audio helper**, adapted from OpenLine's approach. It needs hardware testing on each exact phone/OS/carrier combination.

Direct inspection of the owner's Galaxy S25 FE (SM-S731U1) found Android 17/API 37, Exynos `erd9945`, arm64-v8a, a loaded BSNL SIM, shell capture/routing permissions, Telephony Rx/Tx devices, and a Samsung incall uplink profile supporting stereo PCM at 8/16/48 kHz. The helper converts Gemini's 24 kHz mono output to 48 kHz stereo. A standalone real-call probe initialized downlink capture and routed a spoken greeting through Telephony Tx (type 18). The remote listener confirmed clear audio. A second test muted the Samsung physical microphone during digital injection; the listener confirmed the echo disappeared. Capture returned 320,320 samples with nonzero signal. The app now includes scoped microphone muting and restoration. A full Gemini conversation and locked-screen acceptance are not yet tested. See [hardware results](artifacts/hardware-qualification.json).

## Latest updates · 5 December 2026

<img src="docs/assets/linekeeper-logo.png" width="96" alt="Linekeeper logo" />

The dashboard now opens directly to Calls, with Tasks, Devices and Settings. Workspace connection is an optional panel; private data still requires authentication. CSV import sits inside Tasks instead of a separate Campaigns feature. The logo renders white on a transparent surface. Both interfaces use locally bundled, visibly rounded Allo fonts and Kubai icons. Mobile setup has four centered pages, left-aligned fields, fixed progress dots, gentle fades, reachable Back/Continue buttons, 12-hour times and Refero-style sheets/toasts. Instructions and Advanced open separately. An animated solar-flare gradient covers the dashboard and the mobile screens and sheets; branding is wordmark-only, field backgrounds are 90% opaque, and forms stay above the keyboard. The owner approved publication; OTA 5 is live on the preview channel. See [design notes](docs/DESIGN.md) and the [pending to-do list](docs/TODO.md).

| Area                 | Completed / current state                                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Samsung hardware     | Wireless ADB connected; BSNL call, digital greeting and echo fix confirmed by the remote listener                                                  |
| Firebase             | Dedicated project under the Vedic Flow/BillSonic Google account; Mumbai Firestore, Email/Password Auth and Hosting configured                      |
| Key incident         | Original Firebase client key revoked, replacement restricted to six Firebase APIs, runtime loading added, GitHub alert resolved                    |
| App settings         | Separate Settings screen with permission status, Android access shortcuts, version, build, OTA sequence, update UUID, channel and runtime          |
| Expo OTA             | Preview/production channels, fingerprint runtime compatibility, manual check/download/apply; reload blocked during calls or while agent is running |
| Design               | Solar-flare gradient, wordmark branding, rounded Allo, larger Kubai icons, minimal copy, centered setup, Refero-style sheets, keyboard-safe forms |
| Android build        | [APK ready](https://expo.dev/artifacts/eas/SFmBdZODQMx5TNpYsaxfe_191UOYZYII6gJDCQO8e0c.apk), version 0.2.0 / build 3; installed on Samsung by ADB  |
| Remaining acceptance | Default-phone eligibility, OTA 5 on device, Gemini conversation, incoming calls while locked, interruption/recovery                                 |

A dedicated Gemini-only restricted key and workspace account were created privately. The Gemini 3.8 Live WebSocket accepted setup; that is not a completed cellular conversation. Both are now saved privately on the Samsung. Credentials are excluded from Git, APK assets and OTA bundles. Firebase is on pay-as-you-go billing; that does not by itself confirm Gemini paid-tier quotas. See [OTA release metadata](artifacts/ota-updates.json).

This README records verified progress as changes are pushed. Build links are live; their pages are authoritative for queue/completion state. The working product name is **Linekeeper**. Build and install metadata are in [android-build.json](artifacts/android-build.json).

Human escalation currently offers a local **Human takeover — stop AI** button on the Samsung call screen. Automatic caller-requested escalation and adding/merging a remote human into a carrier conference are requested next steps, not implemented or qualified yet. Android exposes conference APIs, but actual BSNL support and a three-phone test are required. The original caller must stay connected; a conference must not be presented as a completed transfer.

## Included

- SIM calling through Android Telecom, default-dialer role, native incoming/ongoing call screen, answer/reject/hangup and IVR DTMF.
- Kotlin foreground service: call state, on-phone Gemini Live WebSocket, PCM bridge, transcripts, post-call summaries, opt-outs, and human takeover.
- Workspace login and owner-scoped Firestore data; phone credentials encrypted using Android Keystore.
- Dashboard: incoming/outgoing/failed counts, call details, transcripts, summaries, CSV export, tasks, contact CSV queues, settings, device heartbeat, charging/battery/internet status and remote stop.
- Tamil/English/Hindi instructions, business reference, auto-answer option, local outgoing allowlist, daily limit, calling hours, call duration cap, bounded audio queues and expiring commands.
- MCP stdio tools to list phones, request authorized calls, check tasks, read calls/transcripts and stop an agent.
- The dashboard starts empty when disconnected. Sample calls appear only after choosing **Sample data** and are labelled.
- Expo Go supports a clearly labelled, read-only UI preview; device operations still require the custom APK. No real keys are needed to review onboarding.
- Settings for required runtime permissions, default-dialer role, full-screen calls, notifications and battery access; no unrelated contacts/SMS/storage permissions.
- Expo OTA for compatible JavaScript and image changes. Native code and permission changes need a new APK. See [OTA guide](docs/UPDATES.md).

## Quick start

Use Node 24.12+ (run `nvm use`).

```sh
npm ci
npm run dashboard
npm run check
npm test
```

Firebase project identifiers are in `config/`. The Firebase client key is loaded from `/firebase-config.json` on Hosting and is intentionally public at runtime, restricted to Firebase APIs. For local development use ignored `config/firebase.local.json` or `FIREBASE_API_KEY`; builds without either provide the labelled preview only. Firestore rules enforce workspace ownership. Never add a Gemini key, password, service-account JSON, or OAuth token to this repository.

On 5 December 2026, GitHub flagged the original Firebase client key. It was deleted, replaced with a narrower Firebase-only key, removed from tracked configuration, and the alert was resolved as revoked. The retired value in Git history is no longer usable. Gemini access was excluded from both keys.

For an installable cloud-built APK:

```sh
cd apps/mobile
npx eas-cli build --platform android --profile preview
```

This is a custom native Expo app. **Expo Go cannot run the dialer/audio module.** The preview uses internal test signing with normal release behavior. A shell-only, DUMP-permission-protected provider bootstraps the random audio-helper token; the APK no longer needs `debuggable true` or `run-as`. It never exposes workspace credentials. Public distribution still requires production signing and a security review.

See [pending work](docs/TODO.md), [installation](docs/INSTALL.md), [test plan](docs/TESTING.md), [architecture](docs/ARCHITECTURE.md), [research and failure modes](docs/RESEARCH.md), [BSNL Tamil Nadu notes](docs/BSNL.md), and [MCP setup](docs/MCP.md).

## Important boundaries

- API orchestration runs on the phone. Gemini inference still runs in Google's cloud. Firebase stores workspace call data; this is not offline or wholly local AI.
- No static IP is needed. The dashboard has a stable Firebase HTTPS hostname. The phone only makes outbound TLS connections, so mobile CGNAT is not a problem.
- Locked-screen operation is designed around Android's native Telecom services and an explicitly started foreground service. OEM battery controls, force-stop and reboot can stop it. After reboot, reopen the app and restart the ADB helper. There is no claim of unattended cold-boot recovery.
- Unattended calls stay blocked until the user confirms two-way hardware qualification. Qualification is invalidated by a changed Android build fingerprint.
- Ordinary retail mobile SIMs are not a production promotional robocalling route in India. Use a carrier-approved commercial setup and applicable designated number series for marketing. The queue is intended initially for consented tests and permitted personal tasks.
- Call audio, lock-screen behavior, operator behavior, model access and summaries require real-device validation. A submitted cloud build is not a successful build or end-to-end call.

## Repository

| Path               | Responsibility                                                |
| ------------------ | ------------------------------------------------------------- |
| `apps/mobile`      | Expo app and local Kotlin Expo module                         |
| `apps/dashboard`   | React/Vite dashboard                                          |
| `packages/core.ts` | Validation, CSV import/export and metrics                     |
| `firebase`         | Firestore rules and index                                     |
| `mcp`              | Desktop stdio MCP adapter; execution stays on phone           |
| `scripts`          | Firebase setup/deploy, optional local build and ADB bootstrap |
| `docs`             | Installation, testing, research and operating limits          |

The shell attribution setup is adapted from [OpenLine](https://github.com/Manohar-k-Reddy/openline) under MIT. Its copyright and license are retained in [licenses/OpenLine-MIT.txt](licenses/OpenLine-MIT.txt). Other researched projects are linked in the research document; their code is not included.

Samsung's `ConfigurationController` workaround follows the platform issue documented by [scrcpy](https://github.com/Genymobile/scrcpy/issues/4467), © Genymobile, licensed under [Apache 2.0](licenses/scrcpy-Apache-2.0.txt). The small standalone probe in `tools/android/CallRouteTest.java` is for explicitly authorized calls, not automatic background diagnostics.
