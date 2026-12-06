# DialSonic: your Android phone as an AI calling agent

DialSonic turns an Android phone and its SIM into an always-on AI phone agent. Gemini Live answers and places real SIM calls, and the owner gives it jobs by calling it from their own number ("find 5 car battery shops in Chennai, get prices and negotiate"), by chat in the app, or from Claude/ChatGPT. It runs on the phone itself. Firebase stores data, and a small relay remains only for the AI-app connector.

- **Dashboard:** https://dialsonic.web.app
- **Expo project:** https://expo.dev/accounts/navycodesvibrance/projects/linekeeper
- **Phone used:** Samsung Galaxy S25 FE (SM-S731U1), BSNL SIM. Owner/master number +91 98841 16525.

## What it does

- **Answers calls** as the owner's assistant, in English, Hindi, Tamil and more, using the owner's knowledge base. Calls it handles itself stay silent and keep the screen dark. Calls that need the owner ring and show a plum call screen.
- **Owner mode:** calls from the master number get a personal assistant. It finds businesses on Google Maps, calls them in a batch, negotiates, then calls the owner back with a written report.
- **Campaigns:** import an Excel or CSV sheet. DialSonic finds the phone column, uses the other columns as context, and calls everyone with spacing.
- **Follow-ups:** a "For you" inbox lists callers who asked for the owner, missed calls and early hang-ups. There's a booking calendar, caller memory, an evening digest, and an optional automatic call-back.
- **Spend control:** estimated ₹ per call, exact Gemini tokens per call, and a daily spend cap that pauses the agent.
- **Cost saving:** on-phone voice detection sends only speech to Gemini (Live bills silence too), and context compression is on for long calls.
- **AI apps:** a native "Connect AI apps" screen makes a private link for Claude, ChatGPT or any MCP app. Tools include `give_task` (hand over a job), call batches, results and transcripts.

## How it works

```
Caller / SIM ─ Android Telecom ─ DialSonic (Kotlin service)
                                   ├─ audio helper (ADB shell user) ⇄ call audio, 16 kHz in / 48 kHz out
                                   ├─ Gemini Live (WebSocket from the phone)  ← voice of every call
                                   ├─ OnPhone: skills, reports, assistant, knowledge, chores (Gemini Flash + Places)
                                   └─ Firestore (users/{uid}/…)  ⇄  app screens · web dashboard
Claude / ChatGPT ─ MCP relay (Cloud Run) ─ Firestore      (only remaining server; a phone tunnel can replace it)
```

- **App:** Expo SDK 58, React Native, Expo Router, Reanimated, `expo-audio`. Native module in `apps/mobile/modules/phone-agent` (Kotlin).
- **Updates:** JS and UI ship by OTA (`eas update`, fingerprint runtime). Native changes need an APK; see [docs/UPDATES.md](docs/UPDATES.md).
- **Audio helper:** Android blocks normal apps from SIM call audio, so a small helper started once over Wireless debugging carries it. DialSonic restarts it by itself after reboots as long as Developer options stays on and Wi-Fi is available. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Repository

| Path | What |
|---|---|
| `apps/mobile` | Android app (screens in `src/app`, native module in `modules/phone-agent`) |
| `apps/dashboard` | Web dashboard (Vite + React, Firebase Hosting) |
| `mcp` | MCP relay for Claude/ChatGPT (Cloud Run) |
| `packages` | Shared helpers (commands, pricing) |
| `firebase` | Firestore rules and indexes |
| `docs` | Handoff notes, architecture, design, updates, research, to-do |

## Branches

- `main`: what is installed on the phone; JS and UI OTAs are published from here.
- `next-apk`: native changes for the next APK. It merges `main` regularly; after an APK is installed, `main` catches up with it.

## Status (6 December 2026)

- **APK build 9 is installed** on the Samsung (Log out, owner contact lookup, scheduling, task status, enquiry capture). The agent runs Gemini 4 Live with auto-answer on.
- **Call scripts ship by OTA:** `apps/mobile/src/prompts.ts` is synced to the phone whenever the agent runs, so prompt changes need no APK.
- **Next and final APK (build 10)** is staged on `next-apk`: owner numbers ignore calling hours, location-aware answers, call-backs that carry the conversation, recent-calls and bookings tools, incoming SMS sync. The onboarding redesign goes into the same build.
- **First full AI SIM call passed** on the S25 FE. Owner mode, on-phone skills, reports, voice detection, the call screen, sounds and motion shipped earlier.
- **Cost:** Gemini Live is about ₹1.4/min at ₹94/USD (all Live models cost the same), with no telephony or server cost. That's cheaper than assembled speech-to-text → text model → text-to-speech stacks and hosted voice-bot platforms. See [docs/RESEARCH.md](docs/RESEARCH.md).

Detailed progress, decisions, quirks and next steps: **[docs/HANDOFF.md](docs/HANDOFF.md)** and **[docs/TODO.md](docs/TODO.md)**.
