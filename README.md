# Linekeeper — AI Agents Phone

An Expo / React Native Android phone agent, with a native Kotlin call runtime, Gemini Live streaming, a React dashboard, Firebase Authentication/Firestore/Hosting, and an MCP bridge.

**Dashboard:** https://linekeeper-navy-20261205.web.app
**Expo project:** https://expo.dev/accounts/navycodesvibrance/projects/linekeeper

## Status

This is a development prototype, not a production-qualified unattended telephone appliance. The dashboard builds and the core tests pass. The APK is built using EAS cloud. Stock Android does not give a normal app access to cellular call audio. This project therefore includes an **experimental, authenticated, ADB-launched shell audio helper**, adapted from OpenLine's approach. It needs hardware testing on each exact phone/OS/carrier combination.

Direct inspection of the owner's Galaxy S25 FE (SM-S731U1) found Android 17/API 37, Exynos `erd9945`, arm64-v8a, a loaded BSNL SIM, shell capture/routing permissions, Telephony Rx/Tx devices, and a Samsung incall uplink profile supporting stereo PCM at 8/16/48 kHz. The helper converts Gemini's 24 kHz mono output to 48 kHz stereo. A standalone real-call probe initialized downlink capture, routed the spoken greeting through Telephony Tx (type 18), and the remote listener confirmed hearing it. Capture returned 319,680 samples with nonzero signal. The listener reported slight echo, which remains under investigation. A full Gemini conversation and locked-screen acceptance are not yet tested. See `artifacts/hardware-qualification.json`.

## Included

- SIM calling through Android Telecom, default-dialer role, native incoming/ongoing call screen, answer/reject/hangup and IVR DTMF.
- Kotlin foreground service: call state, on-phone Gemini Live WebSocket, PCM bridge, transcripts, post-call summaries, opt-outs, and human takeover.
- Workspace login and owner-scoped Firestore data; phone credentials encrypted using Android Keystore.
- Dashboard: incoming/outgoing/failed counts, call details, transcripts, summaries, CSV export, tasks, contact CSV queues, settings, device heartbeat, charging/battery/internet status and remote stop.
- Tamil/English/Hindi instructions, business reference, auto-answer option, local outgoing allowlist, daily limit, calling hours, call duration cap, bounded audio queues and expiring commands.
- MCP stdio tools to list phones, request authorized calls, check tasks, read calls/transcripts and stop an agent.
- Clearly labelled sample-data preview. No sample record is presented as a real call.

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

This is a custom native Expo app. **Expo Go cannot run the dialer/audio module.** The preview APK is intentionally development-signed and debuggable so the ADB bootstrap can read its private helper token with `run-as`. Do not use this signing/debug configuration for public Play Store distribution.

See [installation](docs/INSTALL.md), [test plan](docs/TESTING.md), [architecture](docs/ARCHITECTURE.md), [research and failure modes](docs/RESEARCH.md), [BSNL Tamil Nadu notes](docs/BSNL.md), and [MCP setup](docs/MCP.md).

## Important boundaries

- API orchestration runs on the phone. Gemini inference still runs in Google's cloud. Firebase stores workspace call data; this is not offline or wholly local AI.
- No static IP is needed. The dashboard has a stable Firebase HTTPS hostname. The phone only makes outbound TLS connections, so mobile CGNAT is not a problem.
- Locked-screen operation is designed around Android's native Telecom services and an explicitly started foreground service. OEM battery controls, force-stop and reboot can stop it. After reboot, reopen the app and restart the ADB helper. There is no claim of unattended cold-boot recovery.
- Unattended calls stay blocked until the user confirms two-way hardware qualification. Qualification is invalidated by a changed Android build fingerprint.
- Ordinary retail mobile SIMs are not a production promotional robocalling route in India. Use a carrier-approved commercial setup and applicable designated number series for marketing. The queue is intended initially for consented tests and permitted personal tasks.
- Call audio, lock-screen behavior, operator behavior, model access and summaries require real-device validation. A submitted cloud build is not a successful build or end-to-end call.

## Repository

| Path | Responsibility |
|---|---|
| `apps/mobile` | Expo app and local Kotlin Expo module |
| `apps/dashboard` | React/Vite dashboard |
| `packages/core.ts` | Validation, CSV import/export and metrics |
| `firebase` | Firestore rules and index |
| `mcp` | Desktop stdio MCP adapter; execution stays on phone |
| `scripts` | Firebase setup/deploy, optional local build and ADB bootstrap |
| `docs` | Installation, testing, research and operating limits |

The shell attribution setup is adapted from [OpenLine](https://github.com/Manohar-k-Reddy/openline) under MIT. Its copyright and license are retained in [licenses/OpenLine-MIT.txt](licenses/OpenLine-MIT.txt). Other researched projects are linked in the research document; their code is not included.

Samsung's `ConfigurationController` workaround follows the platform issue documented by [scrcpy](https://github.com/Genymobile/scrcpy/issues/4467), © Genymobile, licensed under [Apache 2.0](licenses/scrcpy-Apache-2.0.txt). The small standalone probe in `tools/android/CallRouteTest.java` is for explicitly authorized calls, not automatic background diagnostics.
