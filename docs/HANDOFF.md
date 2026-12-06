# DialSonic handoff

## Start here — 6 December 2026, ~11:00 IST (for the next coding agent)

### Your job
1. **Redesign onboarding** (`apps/mobile/src/components/SetupStep.tsx`, routes `src/app/setup/*`): simpler, fewer words, with illustrations, diagrams or real screenshots showing each Android step (default phone app, permissions, battery "Unrestricted", Wireless debugging pairing for the audio helper, test call). Also add **Create account inside the app** (Firebase Auth REST `accounts:signUp` from JS, no native needed) and a **"Get a free Gemini key"** helper (opens AI Studio, validates the key with one request).
   - **Accounts:** anyone must be able to create an account. Check that Firebase Auth email/password sign-up is enabled for project `linekeeper-navy-20261205` (the web portal already calls `createUserWithEmailAndPassword`), and add sign-up inside the app.
   - **"Continue without an account":** show a pop-up first: *"Without an account you can't open your dashboard on other devices or connect AI apps (Claude, ChatGPT, Grok). You can create an account later in Settings."* Implement it with **Firebase Anonymous Auth**: enable the Anonymous provider, and have native `Workspace.base()` call `signInAnonymously()` when no email is saved (this is a native change, so it goes into build 10). Data stays under the anonymous uid. Add **Settings → Create account**, which upgrades the same user with `EmailAuthProvider.getCredential` + `currentUser.linkWithCredential`, so calls, knowledge and settings carry over. Hide or disable Connect AI apps and the web-dashboard links while anonymous. Firestore rules already key on `request.auth.uid`; confirm they accept anonymous users, and that MCP connector creation is blocked for them.
2. Walk **every onboarding screen over ADB** with screenshots (phone: Samsung S25 FE, `adb mdns services` → the `_adb-tls-connect` entry, e.g. `192.168.1.11:<port>`; **never** `192.168.1.5:5555`, that's the owner's TV). Fix what you find.
3. Then build **one final APK (build 10)** that contains everything below plus your onboarding work. The owner said: make the APK, finish, and stop pushing OTAs one by one. He has authorised that single build **for the onboarding work**; don't start any other native builds.

### Installed right now
- **APK build 9** (EAS `4b8affa9…`, runtime `90a0899b53182c5e94eaad52924e13e81c522748`), installed 6 Dec 10:06 IST with data kept. Agent **running**, auto-answer **on**, `liveModel` = `gemini-4-live`, `businessName` = Navyansh. Background location granted ("Allow all the time").
- `main` = build 9 runtime plus OTAs, latest `ddc4290`. Every OTA so far is published (channel `preview`).
- Web dashboard deployed at dialsonic.web.app (plum colours, Excel-style sort/filter tables, date filters, SMS section; the settings form now sends only edited fields).

### Waiting on `next-apk` (worktree `/private/tmp/dial-native-owner`, head `794bf41`, compiles)
- Owner numbers (`ownerNumbers` plus `humanNumber`) ignore calling hours. Everyone else keeps 9–20.
- `{place}` placeholder: the phone's area and coordinates, owner sessions only (Geocoder, refreshed off the main thread, "fused" provider fallback).
- `web_answer` gets the owner's location plus Google Maps grounding, for "distance to the airport" style questions.
- Call-backs append the current conversation to the mission (`conversation(callId)`), so a call-back knows why it's happening.
- New owner tools: `recent_calls`, `list_bookings`. Native default scripts were rewritten too, but the OTA-synced prompts override them (see below).
- Incoming personal SMS sync (`e782c7d`, from the other session).
- **Before building:** `git merge main` into `next-apk` (main has many JS commits since `65fcfea`). **After installing:** update `apps/mobile/src/prompts.ts` so `OWNER_PROMPT` uses `{place}`, `recent_calls` and `list_bookings` (the build-9 version tells it to fall back to Chennai), then merge `next-apk` → `main`.

### How prompts ship now (no APK)
`apps/mobile/src/prompts.ts` holds `OWNER_PROMPT`, `CALL_PROMPT` and `RECEPTIONIST_TASK`. `syncPrompts()` runs in `App.tsx` whenever the agent is running: it compares them with `Agent.settings()` and sends a `settings` command if they differ. Placeholders on build 9: `{owner} {language} {knowledge} {task} {now}`; `{place}` needs build 10. Safety rules (AI disclosure, opt-out, injection) are appended natively and can't be removed.

### Fixed today (6 Dec)
- **Missed calls on 5 Dec night (22:46, 22:48):** the web Settings form sent `autoAnswer:false`, `businessName:""` and `knowledge:""` because it never loaded the phone's values. It now sends only edited fields. There's also a new **Settings → Call features → Answer calls automatically** switch in the app.
- **White screen after Log out → sign in:** `src/app/setup/access.tsx` was an empty file (my onboarding change `cb61c3e`). Restored. Returning users with a saved name and number now skip straight home after the account step.
- Call-backs with no context ("I don't know why I called you"): the owner prompt now makes `schedule_callback` notes restate the request, and call-backs open with "Hi Navyansh, calling you back…". Build 10 also appends the transcript.
- Smarter scripts (act instead of asking; plan multi-step jobs; caller receptionist for projects, pitches, invitations and meetings). Knowledge base: "Meetings and Appointments" section plus a **Resume** file built from navygeeks.in.
- App: Log out (build 9), rename phone (Dashboard → Phone → Rename; stored as `devices/{id}.label`), Today/7/30/Custom date ranges with a calendar and All time, SMS filter fixed, fields scroll above the keyboard, custom spend cap with a Set button (rejects preset amounts; chip shows the saved amount), Call AI = Gemini 4 Live only (all Live models cost the same), Summary AI adds Gemini 3.5 Flash-Lite (cheapest), AI model pricing page removed, voice picker shows gender and style, slow "liquid" colour flow inside gradient buttons (`src/components/Shine.tsx`).

### Owner preferences (keep)
Plum/cream/peach, green only for "ready/good", one radius each for boxes (16) and pills (999), Anton display font, short wording, one-handed layout, everything inside the app (YouTube video). Search online before relying on API quirks. No APK unless he says so (this onboarding build is the exception he approved).

## Shipped and checked (5 Dec, other session)

- Restored auto-answer through a settings command and verified that the phone accepted it. Saving unrelated dashboard settings now preserves auto-answer. A fresh incoming call still needs to verify pickup.
- The call to `9566216689` was transcribed correctly. The database rejected its batch command because the phone used a 20-minute expiry and the rules allowed 16 minutes. A scoped rule fix was deployed. The separate two-minute callback was queued but failed outside the configured 09:00–20:00 calling hours. Build 9 checks scheduling hours before confirming. Neither historical call was replayed.
- A repeated response appeared twice in the call transcript. The transcript does not establish whether both copies played aloud or whether background noise contributed.
- Dashboard Hosting changes are deployed. Calls and SMS share inclusive start/end date controls using the browser's local timezone. Outgoing SMS has its own section with submission status. Long incoming and outgoing SMS show short previews and expand to the original body with line breaks. Call details use higher contrast and join consecutive fragments by speaker. Safari desktop showed the live Calls date controls and SMS previews, and the full SMS expanded on click. Narrow-width layout and date filtering via the browser input still need a manual check.
- The live knowledge-base prompt includes SMS drafting guidance for short replies and plain-text dash bullets for lists. The settings write was verified. A fresh call has not verified the resulting draft. The installed native SMS tool caps drafts at 1,000 characters. The dashboard displays the full stored body.
- BSNL's ₹147 plan did not list an outgoing SMS allowance. Android had granted SEND_SMS, but inspection did not reveal a carrier rejection code. Existing dashboard records mean submitted to Android with delivery unconfirmed. See [BSNL.md](BSNL.md).
- Workspace type checks, mobile lint, dashboard builds, and core tests passed in the earlier release work. Firebase compiled and deployed the updated rules. Browser verification covered the live desktop UI as noted above.

## Pick up next

See **Your job** at the top. While walking the screens, also check on the handset:
- On device: the custom spend cap chip, the Custom date range calendar, Rename with the keyboard open, and the Call features auto-answer switch. These shipped by OTA and only some screens were checked by screenshot.
- After build 10: a real owner call asking "distance from here to the airport", "call me back in a minute" (the call-back should open with the reason), and an after-hours call-back to the master number.

## Earlier notes

The sections below are historical. Use the current state above for installed build, OTA, and deployment details.

Repo: `/Users/navy/Desktop/AI-Phone-Agent` (GitHub `navyansh1/AI-Agents-Phone`, public). Expo SDK 58 Android app + Kotlin native module (`apps/mobile/modules/phone-agent`), web dashboard (`apps/dashboard`), MCP relay (`mcp/`), Firebase project `linekeeper-navy-20261205` (Google account navyvibrance@gmail.com). Owner's phone: Samsung S25 FE (BSNL SIM), owner/tester number **+919884116525**. Secrets live only in git-ignored `config/*.local.json` (`device.local.json`: email/password/geminiKey/workspaceUid; `mcp.local.json`: mcpToken/placesApiKey).

## Branch model (important)
- `main` must always match the **installed APK's runtime** so OTAs land. The installed build and OTA details are in the current state above. Check before every OTA: `npx expo-updates runtimeversion:resolve --platform android` (in `apps/mobile`).
- `next-apk` = native changes for the next build (already merged with all of `main`). Build only when the owner says "build".
- `apps/mobile/.gitignore` is **part of the fingerprint**: don't edit it (Gradle-output ignore lives in root `.gitignore`). Delete `apps/mobile/modules/phone-agent/android/build` after local compiles.
- OTA publish: `npx eas-cli update --branch preview --environment preview --platform android --message "…" --non-interactive`.
- Local native compile check (no cloud build): `npx expo prebuild -p android --no-install`, temporarily symlink NDK 27.1→27.0 (`~/Library/Android/sdk/ndk/27.1.12297006` is an incomplete install; move aside, symlink, restore after), then `JAVA_HOME=/opt/homebrew/opt/openjdk@17 ./gradlew :phone-agent:compileReleaseKotlin -Pkotlin.compiler.execution.strategy=in-process`, then `rm -rf apps/mobile/android`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Done in this period
1. **Renamed to DialSonic** (display name, strings, AI greeting, call screen text). Package id unchanged `com.navy.phoneagent` (so installs keep data/role). Icon built from owner art `~/Downloads/DialSonic Pastel Logo.png` (adaptive fg/bg/monochrome in `apps/mobile/assets`); splash = cream wordmark on `#241e28`.
2. **Dashboard moved to https://dialsonic.web.app** (new Firebase Hosting site, added to Auth authorized domains); `linekeeper.web.app` 301-redirects with path. `config/portal.json` and `firebase.json` site updated.
3. **Build 6 built and installed** (EAS build `020ea8b4-53bc-4ae7-84cc-33559b64eaa7`, signer SHA-256 `fac61745…3b9c`, same as earlier builds → `adb install -r` keeps data). Contains: helper class kept via R8 rules, ADB stream fix, helper detection by `pgrep -f '[l]inekeeper_audio'`, `start()` returns Unit, dialer DIAL filters, in-app Wireless-debugging pairing (libadb-android), owner-gated phone-control primitives (shell/Termux), workspace data functions, keyboard-controller, expo modules (location, contacts, print, sharing, clipboard, haptics, document-picker), DialSonic icon/splash.
4. **Phone re-setup after owner reinstalled** (data wiped): credentials typed via ADB, runtime permissions via `pm grant`, `appops set … ACCESS_RESTRICTED_SETTINGS allow`, `deviceidle whitelist`, default dialer role chosen in UI, in-app pairing completed. A stale audio helper (old token) was replaced via `scripts/start-audio-bridge.py` (current helper PID was 3939).
5. **Root cause of silent AI calls found:** Gemini API **prepaid credits depleted** (Live socket closes 1011). Fixed by owner: imported project `linekeeper-navy-20261205` into AI Studio (navyvibrance@gmail.com), Firebase Payment / Tier 1 prepay. Verified Gemini 4 Live (first audio 2.3 s) and 3.8 Live (0.9 s).
6. **First full AI SIM call succeeded (17:13 IST):** probe call to +919884116525, AI greeted, heard "mango", hung up, summary written, ~₹0.65. Device still `qualified:false` until owner taps both confirmations on the Test call audio screen (unknown if done).
7. **OTAs published to build 6:** no blur box on header; wordmark not clipped; header below camera cutout; +91 default `PhoneInput` with country picker (lists auto-normalised); plum palette everywhere (no greens); background drift 12 s→4.5 s.
8. **Server (Cloud Run `linekeeper-mcp`, asia-south1, revision 00004):** `mcp/src/skills.ts` + routes in `mcp/src/http.ts` authenticated with Firebase ID tokens: `GET /tools`, `POST /tool` (caller: remember, recall; owner-only: find_businesses [Places, location bias], queue_calls [batchId], call_results, web_answer [Gemini + google_search]); `/kb` (GET), `/kb/prompt`, `/kb/files` (Excel/CSV via `xlsx`, PDFs/images via Gemini) → compiled to `users/{uid}/knowledge/compiled`. Env: `GEMINI_API_KEY`, `SKILL_MODEL=gemini-3.8-flash`, `PLACES_API_KEY`, `MCP_TOKEN`, `PHONE_AGENT_UID`. Deploy: `npx esbuild mcp/src/http.ts --bundle --platform=node --format=esm --target=node22 --external:firebase-admin --external:xlsx --outfile=mcp/deploy/server.mjs`, write `mcp/deploy/package.json` deps (firebase-admin, xlsx), `gcloud run deploy linekeeper-mcp --source mcp/deploy …`. All routes tested end to end.
9. **Firestore rules:** scheduled commands (`notBefore` ≤ 7 days, `expiresAt ≤ notBefore+16 min`), owners can read `knowledge/**` and `contacts/*`. Deployed via `python3 scripts/deploy-firebase.py` (also deploys hosting).
10. **Dashboard (deployed):** `Knowledge.tsx` (big prompt + file uploads), `Campaign.tsx` (Excel/CSV → spaced calls, phone column auto-detect, +91, `{Column}` placeholders, other columns as context), `FinOps.tsx` (₹ by day/kind, minutes, tokens), plum theme in browser and in-app (`?app=1` hides web chrome). Old CSV import removed.

## On `next-apk`, compiled, NOT built yet
- Gemini `onClosing` handled (errors surface instead of silent call); call screen says DIALSONIC; stale `lastError` cleared on new inbound calls; `ensure()` replaces a running helper that rejects this install's token.
- Owner-editable call script `callPrompt` and owner script `ownerPrompt` (placeholders `{owner} {language} {knowledge} {task} {now}`), short opening "Hey, I'm {owner}'s assistant", no disclaimer; native rule kept: never claim to be human if sincerely asked.
- `schedule_callback` tool + `pump()` respects `notBefore`.
- **Owner mode**: calls from `ownerNumbers`/`humanNumber` get owner script + owner server skills; server skills fetched from `/tools`, executed via `/tool` asynchronously (tool responses no longer block audio).
- Knowledge base injected per call (≤60 k chars); Gemini `usageMetadata` stored on call docs (`usage`, `usageMessages`, `ownerCall`, `liveModel`); native `idToken()`; remote settings accept `callPrompt`, `ownerPrompt`, `ownerNumbers`.
- Before building: bump `versionCode` to 7, verify dex contains `ShellAudio` and signer matches, `adb install -r`.

## Still to do
1. **Not written yet:** restyle native `CallActivity` (in `AgentInCallService.kt`, still dark green `0xff101c18` + default buttons) to plum/cream, and **don't wake the screen / launch CallActivity when DialSonic itself handles the call** (auto-answer or agent-placed); only full-screen for calls needing the owner.
2. Build APK 7 when owner says, install, test owner mode ("find 5 car battery shops near me… call me back").
3. Native dashboard screens in the app (OTA, using `workspaceQuery` etc.) after APK 7.
4. Merge transcript fragments into sentences (dashboard + MCP `get_call_transcript`).
5. MCP link scopes (calls-only vs phone control) and phone-control MCP tools; command log.
6. Update README/TODO (out of date; still say Linekeeper/OTA 5).

## Gotchas
- In-app pairing/ensure turns **Wireless debugging off** afterwards → ADB from the Mac drops; owner re-enables it. `adb mdns` auto-connect creates duplicate device entries; use `ANDROID_SERIAL`.
- Helper process `comm` is `main`; detect with `pgrep -f '[l]inekeeper_audio'`; helper listens on 127.0.0.1:18765 and closes a session after 15 s without client writes.
- Gemini billing is **AI Studio prepaid credits**, separate from Firebase pay-as-you-go.
- Owner wants: minimal APK rebuilds, everything else OTA/server; plum `#241e28` / cream `#faf5f0` / peach `#f3d6b0` palette; +91 defaults; Hindi/Tamil/English.

---

# Update, 5 Dec 2026 evening (second session)

## Done since (all on `main` and OTA'd to build 6 unless marked APK 7)
- **Native app screens:** dashboard (For you · Calls · Tasks · Spend · Phone), call detail with merged transcript, Knowledge base (reads/edits `knowledge/settings` + files via Workspace; works on build 6), Connect AI apps (native on build 6, see below), Calling campaign (Excel/CSV via server `/sheet`, APK 7), Ask DialSonic chat (server `/agent`, APK 7), folded Settings, Call features switches, one-tap updates, test call in 3 steps.
- **Server (`mcp/src`):** `agent.ts` (Gemini tool loop: find_businesses, queue_calls, schedule_call, call_results, web_answer, recent_calls, notes, run_on_phone), `features.ts` (switches in `users/{uid}/settings/features`, behaviour rules appended to the compiled knowledge base, `/cron` for spend cap, evening digest, follow-ups, recompiles), bookings skills, `/batch-done` reports, `/connectors`, `/sheet`, MCP `give_task`. Batch calls get staggered `expiresAt`.
- **Cloud Scheduler for `/cron` is NOT set up** (needs owner approval; command in the chat history / below). `CRON_SECRET` is set on Cloud Run and stored in `config/mcp.local.json` (`cronSecret`).
- **APK 7 (`next-apk`, compiles, not built):** redesigned plum call screen; app-managed ringing (`IN_CALL_SERVICE_RINGING=true`, rings only when a call needs the owner); screen stays dark for AI-handled calls; batch report call-back to owner; redial-guard fix in `pump()`; Live context-window compression (24k→12k); Wireless debugging left as the owner had it.

## Learnings and quirks (read before changing things)
- **Two branches:** JS/server work goes on `main` and OTAs to build 6; native goes on `next-apk`. Check `git branch --show-current` before editing — working on `next-apk` by accident changes the fingerprint. Always run `npx expo-updates runtimeversion:resolve --platform android` (must be `c6f5918a…` for build 6) before `eas update`.
- **Build 6 has no ID token for JS.** Anything needing the Cloud Run server from the app only works on APK 7; for build 6 use the Workspace functions (`workspaceGet/Query/Add/Update/Delete`, paths relative to `users/{uid}`) plus Firestore rules. Workspace can't reach top-level collections or the user doc itself.
- **Connector links without a token:** secret = two Firestore auto-IDs (Android SecureRandom), SHA-256 in JS (`src/sha256.ts`, Hermes has no crypto), doc `users/{uid}/connectors/{hash}`; server finds it with a collection-group query on `hash` (field override in `firebase/firestore.indexes.json`, deployed by `scripts/deploy-firebase.py`).
- **ADB walkthroughs:** `uiautomator dump` fails ("could not get idle state") because the haze background animates forever, and a stale `/sdcard/ui.xml` gets read back — drive by screenshot coordinates instead. Don't force-stop the app (stops the agent service and, on build 6, the helper check turns Wireless debugging off). Load OTAs with Settings → Updates → Check for updates (JS reload only). `adb mdns services`: the phone is the `_adb-tls-connect` entry; `192.168.1.5:5555` is the owner's **TV** — never connect to it. Secure lock screen screenshots come back black.
- **`<Link asChild>` around a `Pressable` with a style function drops the style** (rows collapsed to a column). Use `router.push` in `onPress`.
- **React Compiler lint** flags `Date.now()` in render/handlers defined in render; use a module-level `stamp()` helper.
- **Gemini Live billing** re-bills the whole context every turn and has no caching; keep the knowledge base short, use compression, cap call length.
- **Firestore rules for subcollections** need explicit `match` blocks; `match /users/{uid}` covers only the user doc.
- **Owner preferences:** no green except the ready tick (#4ade80); plum/cream/peach; one radius for boxes (16) and pills (999); short wording; settings folded; everything inside the app (it's for a YouTube video); search online for quirks before shipping.

---

# Update, 5 Dec 2026 night (third pass)

## State
- **Installed:** build 6 with OTAs up to "Settings pages, Skip silence switch" (from `main`).
- **Building:** APK 7 on EAS (`aacb1a35-12a8-4cd0-a748-910bb3a632c8`) from `next-apk` @ `572506a` (on-phone version). Earlier APK 7 builds were cancelled on purpose. After it is installed: publish an OTA from `next-apk` (onboarding redesign `cb61c3e` is JS-only), then merge `next-apk` into `main` so OTAs target APK 7's runtime.
- **Server work moved to the phone:** `apps/mobile/modules/phone-agent/.../OnPhone.kt` (skills, batch reports + owner call-back, Ask DialSonic assistant via `assistantAsk/History/Clear`, knowledge via `kbSavePrompt/kbAddFile/kbRemoveFile`, chores every 5 min). Cloud Run is now only needed for the MCP connector. Cloud Scheduler was never created and is no longer needed.
- **Places key:** must be sent to the phone once via a `settings` command (`placesKey`, value in `config/mcp.local.json`); the phone stores it and deletes it from the command doc.

## Added this pass
- Motion everywhere (Reanimated, already in build 6): page entrances, status cross-fade, staggered rows, sliding tab highlight, count-ups, growing bars, animated chips, shimmer, typing dots, spring buttons with haptics, settings sections slide in.
- Refero UI sounds via `expo-audio` (APK 7): sent, saved, connected, passed, reply, error. Sparse by design.
- Dashboard: Online/Offline with green dot, date range (Today/7/30/All), stats "Calls made / received / Talked through / Didn't connect". Call detail: task clipped with Show more, transcript scrolls in its card with Copy.
- Settings: sections are their own route (`/section?section=…`) so Back returns to Settings; new Advanced page (voice, call/summary AI, calls per day, hours); Call features includes Skip silence (sends `vad` to the phone).
- Onboarding: 3 steps (Account · About you with language chips and "DialSonic answers my calls" · Phone access with "Do this later").
- Home: one status line; green phone icon when ready, red when paused/offline.
- Fonts: Anton (Impact-style, OFL) as `Display`; Allo for body.

## More learnings
- `react-native-reanimated` / `react-native-worklets` were autolinked into build 6 even though not declared; declaring them at the same versions did not change the fingerprint. Adding a new native package (e.g. `expo-audio`) does — keep those on `next-apk`.
- Reanimated 4 + React Compiler lint: use `sharedValue.set(...)` in handlers; don't call `Date.now()` during render (module-level `stamp()` helper).
- Pushing the same Expo Router route with new params reuses the screen (Back skipped it); use a separate route file for drill-in pages.
- EAS free tier: Android builds take ~17–20 min after queueing.

---

# Update, 5 Dec 2026 late night (fourth pass)

## State
- **Installed:** APK 7 (build 7, runtime `ff868585…`) with OTAs up to "Centre home status" from `main`. Agent running, Places key on the phone, owner name set to **Navyansh** (settings command `businessName`).
- **Building:** APK 8 (EAS `1317b97f-e429-4bed-90a7-d376eb596b13`) from `next-apk` with the call-drop fix, Gemini session resumption, SMS skill. After install: `adb install -r`, start the agent, publish an OTA from `next-apk`/`main` (the toast and home tweaks are on `main`), then merge `next-apk` → `main` again.

## Call cut at 38 s (fixed in APK 8)
- Symptom: owner call ended with `Read timed out` while the owner gave a long instruction.
- Cause: `ShellAudio` (helper) sets `soTimeout = 15000` and ends a session after 15 s without client writes. While the AI listens nothing is played, and the keep-alive ran from `tick()` on the main loop and did not reach it. The helper's own error text ("Read timed out") is forwarded and `Bridge` failed the call.
- Fix: `Bridge` runs a keep-alive thread every 3 s; `AgentService.startBridge` reconnects the audio session (up to 3 times) instead of failing; playback always uses the current bridge.

## Other APK 8 hardening
- Gemini Live session resumption (`sessionResumption` handle; reconnect on `goAway`, unexpected close or failure after the greeting; 3 tries, 1.5 s delay; credit/key/quota errors still end the call).
- `queue_calls` ignores an identical batch within 3 minutes (Gemini can repeat interrupted tool calls).
- Owner calls may last 15 minutes; others use `maxCallSeconds` (default 300).
- `send_sms` skill (`Sms.kt`): owner/assistant can text anyone; other callers only themselves. Owner script offers to text lists or call back.

## UI since APK 7 (OTA)
- Home: wordmark at top, big green/red phone icon, `AgentToggle` (pause/play pill with breathing ring), Dashboard/Settings pinned low, Ask DialSonic moved to Settings → Knowledge & AI apps.
- Refero-style top toasts with sound and haptics (`Toast.tsx`; a toast can carry a specific sound).
- Icons re-rendered at 384 px from Kubai vectors with headless Chrome (ImageMagick drops arc strokes).
- Custom daily spend cap; snappier dashboard tabs; settings sections fade.

## Research notes (for multi-line / production)
- One SIM = one call at a time. Feature phones can only forward incoming calls (`**61*` / `**21*`) to the master phone.
- Extra lines: cheap Samsung phones running DialSonic (A07/M07 4G about ₹11–13k new in Dec 2026; used A-series ₹5–8k). Budget models use MediaTek — verify the test call on one unit before buying more.
- Many simultaneous calls on one number: cloud telephony (Plivo ~₹0.38/min, Twilio ~$0.046/min, Exotel on request) bridged to Gemini Live on a server.
- OTP: DLT registration (~₹5,900 one-time) + SMS at ₹0.10–0.25 (MSG91/Plivo).
