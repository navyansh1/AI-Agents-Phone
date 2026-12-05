# To-do

Updated 5 December 2026 (evening). Checked = done and observed; unchecked = still open.

## Current verification

- [ ] Verify build 8 pricing OTA on the Samsung without interrupting a call.
- [ ] When the owner opts into a native upgrade, exercise ambiguous contact names, an after-hours callback, and caller enquiry capture on device.
- [ ] Check filtered incoming SMS on a later build containing the inbox change; investigate carrier sent receipts and RCS separately.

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
