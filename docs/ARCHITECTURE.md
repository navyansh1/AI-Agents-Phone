# Architecture

```mermaid
flowchart LR
  C[Caller / SIM network] <--> T[Android Telecom]
  T <--> S[DialSonic AgentService · Kotlin]
  S <--> H[Audio helper · ADB shell user]
  H <--> A[Call audio: downlink capture, uplink playback]
  S <-->|WebSocket, PCM 16k in / 24k out| G[Gemini Live]
  S --> O[OnPhone.kt: skills, reports, assistant, knowledge, chores]
  O <--> GF[Gemini Flash / Places API]
  S <--> F[(Firestore users/uid)]
  App[Phone app screens · JS/OTA] <--> F
  Web[Web dashboard] <--> F
  AI[Claude / ChatGPT] --> M[MCP relay · Cloud Run] --> F
```

## On the phone

- **AgentService** (foreground service, `phoneCall` type) owns call state, the Gemini Live session, transcripts, summaries, the command queue (Firestore `commands`, claimed in a transaction) and owner mode.
- **Audio helper:** Android blocks normal apps from SIM call audio. A helper process started through Wireless debugging (shell user) captures the downlink and plays the AI into the uplink on `127.0.0.1:18765`, authenticated by a per-install token. DialSonic restarts it after reboots (it can toggle Wireless debugging itself while Developer options is on and Wi-Fi is up), then restores the owner's Wireless debugging setting.
- **Voice detection:** each 20 ms frame is compared with an adaptive noise floor. Audio is streamed only while someone speaks (plus a 900 ms hangover); otherwise the stream is paused with `audioStreamEnd`, with a 300 ms pre-roll when speech returns. Context compression (24k → 12k tokens) caps per-turn re-billing.
- **OnPhone.kt** replaces the old server: call skills (Maps search, call batches, results, web answers, caller memory, bookings), batch reports and the owner call-back, the Ask DialSonic assistant, knowledge compiling and file reading (Gemini reads PDFs and images; the app parses spreadsheets with SheetJS), and chores every 5 minutes when idle (spend cap, follow-ups, evening digest, recompiles).
- **Call UI:** DialSonic declares `IN_CALL_SERVICE_RINGING` and rings only for calls that need the owner. Calls the AI handles get a quiet notification and the screen stays dark.

## In the cloud

- **Firestore** (serverless): `users/{uid}/devices, commands, calls(/turns), contacts, bookings, reports, knowledge/**, assistant/*, settings/features, connectors`. Rules are owner-only; see `firebase/firestore.rules`.
- **MCP relay** (Cloud Run `linekeeper-mcp`): the only remaining server, needed because AI apps need a public HTTPS address and the phone is behind carrier NAT. Planned replacement: a tunnel run by the phone.
- **Hosting:** the web dashboard at dialsonic.web.app.

## Limits

- One call at a time per phone (DSDS dual SIM too).
- The audio route is OEM-specific; each phone must pass the test call.
- Android 15+ cannot start a phone-call foreground service from boot; the helper restart job or the next incoming call brings the agent back.
- Secrets (Gemini and Places keys, workspace password) live in the app's Keystore-encrypted config on the phone, never in Git, OTA bundles or Firestore.
