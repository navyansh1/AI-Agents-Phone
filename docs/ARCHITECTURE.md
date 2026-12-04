# Architecture

```mermaid
flowchart LR
  D[React dashboard on Firebase Hosting] -->|Owner-authenticated commands| F[Firestore]
  F <-->|Call records, transcripts, heartbeat| P[Expo app + Kotlin foreground runtime]
  P <-->|Direct WSS, PCM and tools| G[Gemini Live cloud]
  P <-->|Authenticated loopback audio| H[ADB-launched shell helper on phone]
  H <-->|VOICE_DOWNLINK / Telephony Tx| T[Android audio HAL]
  P <-->|Telecom / InCallService| S[SIM carrier call]
  T --- S
  M[Desktop MCP stdio adapter] -->|Queue and inspect owner data| F
```

## Responsibilities

React Native presents setup controls. The native service owns call lifecycle and model sessions, so losing the JavaScript UI does not intentionally end a call. `InCallService` delivers real Telecom state. A default phone app must supply a dial intent handler and incoming/ongoing call UI; default-dialer status alone does not grant protected call audio.

The ADB helper runs as Android UID 2000 and authenticates requests using a per-install random token. It binds only to `127.0.0.1:18765`. It exposes audio, not arbitrary shell execution. The token is passed over stdin during bootstrap, not a long-lived public API. PCM input is 16 kHz mono; Gemini output is 24 kHz mono, expanded to 48 kHz stereo for Samsung's incall uplink. Capture, playback and model traffic have bounded queues; errors stop the AI call instead of silently pretending to work.

Firebase SDK persistence retains pending local writes for sync. Remote commands are received from a non-cache snapshot and claimed transactionally before a call is attempted. They expire after 15 minutes, execute one at a time, and are not automatically retried after a crash. A claimed command means an attempted dispatch; call result documents are authoritative for connection/outcome. A crash between claim and dialing can leave an uncertain/claimed task and requires manual review.

Data lives under `users/{uid}` with collections `devices`, `commands`, `calls`, `calls/{callId}/turns`, and `optOuts`. A workspace's phone and dashboard sign in as the same UID. The prototype does not isolate hostile devices within a workspace: an owner and their enrolled phone are trusted together. The MCP adapter uses a user-provided Admin credential and UID, bypassing client rules; protect that local credential and scope its IAM permissions appropriately.

A dashboard hostname is stable; the device does not host a public server. Static IP, port forwarding, carrier public IPv4 and dynamic DNS are unnecessary.

## Runtime limits

The service is started explicitly while the app is visible. It uses Android's `phoneCall` foreground service type and the default-dialer role. A wake lock is held only for an active AI session and is time-limited. Android 15+ restricts starting a phone-call foreground service from boot broadcasts, so boot prompts a manual restart instead of promising automatic recovery. An OEM can still kill a foreground service or disable its network access.

Secrets are encrypted using Android Keystore. A personal BYOK setup still trusts the device owner and a development ADB session. Distributed production apps should use short-lived Gemini credentials from a properly authenticated issuer rather than ship a shared key.
