# To-do

Updated 6 December 2026 (evening). Checked = done and observed; unchecked = still open.

## Next

- [x] Build 11 installed (data kept), agent running, idle CPU measured (≈ 2.5% of the phone with the agent on and the video at rest).
- [ ] Still to check on the phone: call screen, Answer/Decline and Hang up from the notification, Pause agent, contact names (needs a real call).
- [ ] 30 vs 60 fps background: CPU comparison on the phone (60 fps render is in the scratchpad; needs the screen for ~2 min).
- [ ] Retake app screenshots for the website after build 11 and redeploy.
- [ ] Add the owner's cost-comparison table to the website once it arrives.
- [ ] Owner OKs needed: Firestore rules for report call-backs and assistant batches; knowledge-base opening "You are DialSonic…" → "You are Navyansh Kothari's personal assistant…"; deleting the old `linekeeper-mcp` Cloud Run service.
- [ ] Record first-word latency per call (caller stops speaking → first Gemini audio byte) in the call doc.
- [ ] Live-test on device: airport distance, "call me back in a minute" (opens with the reason), after-hours call-back to the master number, recent calls, bookings, incoming SMS sync.
- [ ] Confirm calling hours with the owner (`endHour` is 10 since 6 Dec 10:33).

## Done 6 December (build 11)

- [x] Heat traced to the WebView Flow background (≈235% CPU with the app open); replaced with a native `expo-video` loop that pauses in the background and after 30 s idle. Measurements in PERFORMANCE.md.
- [x] Native call screen redesign; CallStyle notification with Answer/Decline; Hang up action; new notification icons; Pause agent.
- [x] Whole-call token usage, shorter summaries, owner alert when a call can't be placed, calling-hours shift for queued calls, names and 10-digit numbers in reports.
- [x] Website: landing page at /, campaigns illustration, stack comparison, cost calculator with SIM and data, 70+ languages, smaller hero, frame cap on the Flow engine.
- [x] Soft peach dividers in lists; smaller splash wordmark.
- [x] Decided against a default-dialer hot switch (would need Settings); app icon stays as it is.
- [x] Build 11 built on EAS cloud.
- [x] Background at 30 fps; smooth ease to rest and back; idle rest for the button flow, glow and breathing loops.
- [x] Start agent without the phone app role: sheet → Android prompt → agent starts.
- [x] Website and dashboard play the video background on every screen; live engine removed from the site.

## Done 6 December (build 10)

- [x] Onboarding redesign: 4 short steps, drawn Android mock-ups per step, guided phone checklist, walked over ADB.
- [x] Accounts: in-app sign-up and sign-in; guest mode with Firebase Anonymous Auth and a warning sheet; Settings → Create account links the same uid.
- [x] Gemini key helper (AI Studio link, one-request key check).
- [x] Build 10 built once, installed with data kept, agent running; `prompts.ts` uses `{place}`, `recent_calls`, `list_bookings`; `next-apk` merged into `main`; one OTA with walkthrough fixes.
- [x] Settings simplified; custom confirm sheets instead of Android alerts; faster background motion.

## Done 6 December

- [x] Build 9 installed; auto-answer restored; web form no longer blanks settings; onboarding crash fixed; Log out; rename phone; date ranges with Custom calendar; SMS filter; keyboard-aware dashboard; spend cap Set button; Gemini 4 Live only; Flash-Lite summary option; smarter prompts synced by OTA; knowledge base meetings section and resume.

## Earlier work

- [x] APK 7 installed (data kept), agent started, Places key sent, owner name set to Navyansh.
- [x] **APK 8 installed** (EAS `1317b97f`): call-drop fix, session resumption, SMS skill. Install, start agent, republish OTA, merge `next-apk` → `main`.
- [ ] Re-test owner mode on a real call ("find 3 flower shops near me… call me back") after APK 8.
- [ ] On-device check of APK 7: call screen and silent/dark handling, owner mode ("find 5 car battery shops… call me back"), batch report call-back, Skip silence, sounds, motion, knowledge-file upload, campaign import, Ask DialSonic.
- [x] Ask DialSonic moved off home into Settings → Knowledge & AI apps.

## Next APK (8)

- [ ] Audio-helper guard: if the helper is down, don't auto-answer; notify the owner; retry whenever Wi-Fi connects.
- [ ] Phone tunnel (Cloudflare Tunnel in Termux, started by DialSonic) so the MCP connector runs on the phone and Cloud Run can be switched off.
- [ ] Auto-recovery mid-call (Gemini or helper failure → apologise, take a message, alert the owner).
- [ ] Hang up automatically on voicemail, IVR menus and hold music.

## Improvements (mostly OTA)

- [ ] Health card on home: agent, helper, Gemini credit, internet, charging.
- [ ] Live call view with Take over / Hang up / "say this".
- [ ] SMS/WhatsApp alert to the owner for "asked for you", reports and offline.
- [ ] Caller profiles (VIP / blocked), language auto-switch, business hours.
- [ ] Campaign dashboard (progress, outcomes, export, pause), Do-Not-Disturb check.
- [ ] Demo mode with sample data for the YouTube video.
- [ ] Multiple phones/SIMs: spread campaigns, per-SIM persona.

## Done today (highlights)

- [x] DialSonic rename, plum/cream/peach design, Anton display type, consistent radii, one-handed layout, scroll-free chrome.
- [x] Native dashboard (For you, Calls, Tasks, Spend, Phone), call detail with merged transcript, date ranges, clearer stats.
- [x] Native knowledge base, Connect AI apps (hash-only links), campaign import, Settings sections as pages, Call features switches, Advanced page.
- [x] Server work moved into the APK (`OnPhone.kt`); Firestore rules allow the phone to write knowledge, reports, assistant data.
- [x] Gemini Live context compression; on-phone VAD with `audioStreamEnd`.
- [x] New call screen, app-managed ringing, screen stays dark for AI-handled calls; Wireless debugging left as the owner had it.
- [x] Cost, open-model and on-device research (see RESEARCH.md).
