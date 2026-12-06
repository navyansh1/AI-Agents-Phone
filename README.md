# DialSonic: your Android phone as an AI calling agent

DialSonic turns an Android phone and its SIM into an always-on AI phone agent. Gemini Live answers and places real SIM calls, and the owner gives it jobs by calling it from their own number ("find 5 car battery shops in Chennai, get prices and negotiate"), by chat in the app, or from Claude/ChatGPT. It runs on the phone itself. Firebase stores data, and a small relay remains only for the AI-app connector.

- **Made by:** [Navyansh Kothari](https://www.navygeeks.in) (NavyGeeks)
- **Website:** https://dialsonic.web.app (landing page with campaigns, stack comparison and a cost calculator). The web dashboard is at https://dialsonic.web.app/dashboard/.
- **Expo project:** https://expo.dev/accounts/navycodesvibrance/projects/linekeeper
- **Phone used:** Samsung Galaxy S25 FE (SM-S731U1), BSNL SIM. Owner/master number +91 98841 16525.

## What it does

- **Answers calls** as the owner's assistant, in English, Hindi, Tamil and 70+ other languages, using the owner's knowledge base. It speaks as the owner's assistant (or as the business) and never says "DialSonic". Calls it handles itself stay silent and keep the screen dark. Calls that need the owner ring with a native call screen and Answer/Decline buttons in the notification.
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
| `apps/dashboard` | Landing page (`/`) and web dashboard (`/dashboard/`), Vite + React, Firebase Hosting |
| `mcp` | MCP relay for Claude/ChatGPT (`dialsonic-mcp` on Cloud Run) |
| `packages` | Shared helpers (commands, pricing) |
| `firebase` | Firestore rules and indexes |
| `scripts` | Hosting deploy (`deploy-hosting.py`), background video render (`render-flow-video.mjs`) |
| `docs` | Handoff notes, architecture, design, updates, research, performance, to-do |

## Branches

- `main`: what is installed on the phone; JS and UI OTAs are published from here.
- `next-apk`: native changes for the next APK. It equals `main` after build 11.

## Status (6 December 2026)

- **APK build 11** (versionCode 11, version 0.3.0) is built on EAS. Builds are always made in the Expo cloud, never locally. What it adds:
  - The Peach glow background is now a native video loop (`expo-video`, 720×1560 H.264) instead of a live WebView engine. The app used ≈235% CPU with the screen open before; the video pauses in the background and after 30 s idle. See [docs/PERFORMANCE.md](docs/PERFORMANCE.md).
  - A redesigned native call screen: caller name and number, glow avatar, Answer/Decline, Keypad, Take over and End.
  - Call notifications in Android's call style with Answer/Decline or Hang up, a DialSonic notification icon, and a "Pause agent" action.
  - Contact names and 10-digit numbers everywhere. Gemini token usage is summed over the whole call. Shorter summaries. A note to the owner when a call can't be placed. Queued calls outside calling hours wait for the next start.
- **Build 10** brought onboarding, in-app accounts and guest mode, the Gemini key helper and owner-mode tools. Everything else ships by OTA from `main`.
- **Call scripts ship by OTA:** `apps/mobile/src/prompts.ts` is synced to the phone whenever the agent runs, so prompt changes need no APK.
- **Website:** landing page with how it works, campaigns (Excel → phone → calls → results), "Seven bills, or one" stack comparison, a cost calculator that includes SIM and data, and 70+ languages. Deploy from the repo root with `(cd apps/dashboard && npm run build) && python3 scripts/deploy-hosting.py`.
- **Cost:** Gemini Live is about ₹1.3–3 per minute (≈₹2 typical at ₹94/USD), plus the SIM plan. There's no telephony, number rental or server cost. A typical assembled voice-bot stack is ≈₹12.5/min plus a rented number. See [docs/RESEARCH.md](docs/RESEARCH.md).

Detailed progress, decisions, quirks and next steps: **[docs/HANDOFF.md](docs/HANDOFF.md)** and **[docs/TODO.md](docs/TODO.md)**.
