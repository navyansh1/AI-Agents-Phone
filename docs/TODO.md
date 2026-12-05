# To-do

Updated 5 December 2026 (evening). Checked = done and observed; unchecked = still open.

## In flight

- [ ] **APK 7** (EAS build `aacb1a35`): install with `adb install -r` (keeps data), start the agent, then publish the onboarding/Advanced OTA from `next-apk`, merge `next-apk` → `main`.
- [ ] Send the Places key to the phone (settings command `placesKey`; the phone stores it and scrubs it from the command record).
- [ ] On-device check of APK 7: call screen and silent/dark handling, owner mode ("find 5 car battery shops… call me back"), batch report call-back, Skip silence, sounds, motion, knowledge-file upload, campaign import, Ask DialSonic.
- [ ] Decide whether to hide the Ask DialSonic chat (owner prefers calling the master number).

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
