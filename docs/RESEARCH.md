# Research and failure modes

Checked 5 December 2026. Repository claims are attributed to their authors; they are not independent proof that a Galaxy S25 FE or Realme 2 Pro will work.

## Closely related repositories

| Project | Approach and author-reported evidence | Implication |
|---|---|---|
| [OpenLine](https://github.com/Manohar-k-Reddy/openline) | Kotlin SIM gateway, ADB shell audio helper, REST/WebSocket gateway and optional Gemini receptionist. Authors report two-way silent carrier calls on Vivo V40/Android 16. MIT. | Closest non-root reference. We adapted the shell attribution setup and used its telephony-audio approach as a reference. Samsung hardware still needs qualification. |
| [AgentCall](https://github.com/sidinsearch/AgentCall) | Magisk/privileged reference implementation, default dialer, desktop integrations and MCP. Reported qualified phone is POCO M2 Pro with a particular firmware/root tuple. AGPL-3.0. | Useful device qualification/failure guidance. No code copied into this project. |
| [Agente Isabella](https://github.com/viajatech/agente-isabella) | On-phone Gemini Live and Magisk/tinycap/tinyplay audio-mixer injection; reported Samsung Galaxy A72 Qualcomm testing. Non-commercial license with attribution requirements. | Demonstrates the on-phone orchestration pattern. Device-specific mixer controls and licensing make it unsuitable to copy into a commercial Samsung FE product. |
| [PocketDaemon](https://github.com/HyperCoherence/PocketDaemon) | Experimental native Android voice/tools/memory with Magisk privileged integration. | Another research reference rather than proof of broad stock-phone support. |
| [Google Gemini Live examples](https://github.com/google-gemini/gemini-live-api-examples) | Official examples of streaming model sessions. | Useful for API protocol and audio/session patterns, but not an Android SIM-audio solution. |

Similar commercial voice-agent platforms usually connect a cloud model to SIP/VoIP/PSTN providers, rather than inject audio into an ordinary Android SIM call. Android's built-in OEM call-assistance features can have system privileges unavailable to a sideloaded app. Neither design proves a general public Android API for two-way cellular audio.

## What Android permits

[Android's AudioSource reference](https://developer.android.com/reference/android/media/MediaRecorder.AudioSource) reserves VOICE_CALL/VOICE_DOWNLINK capture for components with `CAPTURE_AUDIO_OUTPUT`. [InCallService](https://developer.android.com/reference/android/telecom/InCallService) provides call control and in-call UI, and documents the default-dialer requirements; it does not grant that protected audio access.

ADB developer mode helps because a separately launched shell process can have privileges that an ordinary APK does not. `pm grant` does not turn signature-only protected permissions into runtime grants for your app. Actual shell permissions and OEM HAL behavior must be inspected on the handset. Shizuku can arrange a shell-identity service, but does not guarantee audio routing. Root/system integration can offer additional access, with major device-specific work; it is not implemented or required here.

[Foreground service documentation](https://developer.android.com/develop/background-work/services/fgs/service-types) describes the default-dialer prerequisites for `phoneCall` service type and restrictions on boot-started phone-call services. Locked-screen operation is possible while the correct native services remain active, but force-stop, OEM battery controls and reboot recovery are separate reliability problems.

[Expo's custom native code guide](https://docs.expo.dev/workflow/customizing/) supports local native modules and compiled apps; Expo Go cannot load arbitrary custom modules. [SDK 58 compatibility](https://docs.expo.dev/versions/latest/) matches React Native 0.88, React 19.3, compile SDK 37 and target SDK 36. [EAS infrastructure](https://docs.expo.dev/build-reference/infrastructure/) provides the `sdk-58` Android image used here.

## Gemini protocol

[Live API overview](https://aistudio.google.com/docs/live-api) and [capabilities](https://aistudio.google.com/docs/live-api/capabilities) document a stateful WSS session, 16-bit little-endian PCM audio, 16 kHz input and 24 kHz output, transcription and interruption handling. Model access and lifecycle change; the model ID is configurable. The app defaults to `gemini-3.8-live` and a separate summary model. Verify those IDs in the owner's AI Studio project rather than treating a successful TCP connection as model availability. Long sessions can be ended by the provider; this version stops the call rather than attempting transparent model-session migration.

## Samsung preflight observation

On the actual S25 FE, an ordinary outgoing BSNL test call reached `ACTIVE`. A minimal shell recorder initially failed. Reproducing the full shell context exposed Samsung `CompatSandbox` calling a null `ConfigurationController`; [scrcpy #4467](https://github.com/Genymobile/scrcpy/issues/4467) documents this same vendor failure. Initializing the controller before the system context changed the standalone downlink initialization test to PASS. This workaround is included in `ShellRuntime.kt`; real two-way audio and the app runtime still require separate verification.

## Permissions and roles

| Permission / role | Use |
|---|---|
| `INTERNET` (Expo app manifest) | Firebase and Gemini outbound TLS |
| `CALL_PHONE` | Explicit Telecom outgoing call placement |
| `READ_PHONE_STATE` | SIM/account and phone health |
| `RECORD_AUDIO` | Requested for audio-related setup; by itself does not unlock carrier downlink |
| Default Phone/Dialer role | SIM in-call UI and call lifecycle service binding |
| `BIND_INCALL_SERVICE` service guard | Only Telecom can bind the InCallService |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_PHONE_CALL` | Native service notification and call runtime |
| `POST_NOTIFICATIONS`, full-screen call notification access | Foreground and incoming-call UI, including locked-screen behavior |
| `WAKE_LOCK` | Time-limited active AI call wake lock |
| `RECEIVE_BOOT_COMPLETED` | Reminder notification after reboot; no boot auto-dial |
| Shell `CAPTURE_AUDIO_OUTPUT`, `MODIFY_AUDIO_ROUTING`, `MODIFY_PHONE_STATE` | Experimental shell helper; unavailable as normal runtime APK grants |

This prototype does not request contacts, SMS or accessibility access. It does not scrape arbitrary call history: it records calls observed while its own runtime is active. No storage-wide permission or public phone HTTP port is needed.

## Common failures and the response

| Failure | Cause | Mitigation / remaining limit |
|---|---|---|
| Caller cannot hear model | Output routed to speaker or wrong telephony profile | Inspect actual routed device, use Samsung 48 kHz stereo uplink, require remote listening test; stop on route mismatch |
| Blank or local-only input | Wrong source, missing shell permission, HAL limitation, competing recorder | VOICE_DOWNLINK in shell identity, explicit errors, turn off competing recording clients, hardware qualification |
| Audio server rejects process | Attribution package does not match UID | Shell-context setup adapted from OpenLine; Android updates may still invalidate it |
| Model responds to itself | Capturing combined uplink/downlink or acoustic echo | Capture remote downlink only; no speakerphone-loopback workaround |
| Microphone privacy / room leakage | Physical telephony microphone may remain live | Verify microphone/mute behavior on actual carrier call before unattended use; human takeover must restore expected mic behavior |
| Build works, Expo Go fails | Missing custom native module in Expo Go | Install EAS custom APK |
| Service dies when locked | OEM sleep policy, force-stop, foreground-service restriction | Unrestricted battery, native Telecom/FGS, heartbeat/offline status; overnight/long-duration qualification still required |
| Works until reboot | Shell helper and service are not persistent | Manual helper and app restart; do not claim cold-boot autonomy |
| BSNL call works but model disconnects | Mobile data stops during voice / unstable VoLTE | Initial tests on Wi-Fi; test signal and data handover on the actual SIM |
| Duplicate or delayed calls | Offline snapshots, retries, repeated commands | Transactional claim, server-fresh snapshots, expiry, no automatic replay/retry |
| Silent model session | Wrong key/model/quota, setup failure, session limit | Explicit failures, setup deadline and max call length; failed model does not count as a completed AI conversation |
| Long latency / continued speech after interruption | Audio backlog, network congestion | Bounded buffers, barge-in clear, upload queue limit and call termination on backpressure |
| Misleading call summary | No transcript or model hallucination | Store actual transcript; explicit no-transcript/summary-failed state; prompt for confirmed facts only |
| Remote dashboard unreachable | Phone CGNAT / changing public IP | Host dashboard on Firebase; phone makes outbound connections |
| Wireless ADB crashes during stale auto-connect | Host adb TLS/autodiscovery failure observed in this session | Pair using fresh dialog details, use an isolated ADB server with `ADB_MDNS_AUTO_CONNECT=0`; USB is a simpler fallback |

## Indian commercial calling

[TRAI's 2025 press release](https://cms.trai.gov.in/sites/default/files/2025-02/PR_No.11of2025.pdf) explains restrictions on commercial communication and designated resources. [TRAI's regulatory updates](https://www.trai.gov.in/) should be checked with the originating carrier before production use, including later amendments, sender registration, applicable 140/1600/other designated number series, consent and operator notification of autodialing/artificial voice.

A personal ₹147 BSNL recharge makes a SIM usable for ordinary permitted calls; it does not establish a compliant promotional robocalling business. Use the current implementation for consented tests, reception and permitted personal tasks while arranging the appropriate commercial route.

## Cost and model research (5 Dec 2026)

- **Gemini Live** ≈ $3/M audio-in and $12/M audio-out tokens ≈ ₹1.3 per call minute at list price. It re-bills the whole context each turn and has no caching; silence on an open stream is billed. Mitigations in APK 7: context compression, on-phone VAD with `audioStreamEnd`, max call length, short knowledge base.
- **Assembled cloud cascades** (speech-to-text → text model → text-to-speech) cost about $0.026–0.13/min (₹2.5–10) with ~700 ms latency; Sarvam (Indian languages) is about ₹1.5–3/min. None beats Gemini Live for Hindi/Tamil at similar latency.
- **Open speech-to-speech** (NemotronLabs VoiceChat, PersonaPlex/Moshi, Sophon) needs data-centre GPUs and lacks Hindi/Tamil; LFM2.5-Audio 1.5B is phone-sized but English/Japanese only.
- **On-device cascade** (Google on-device speech recognition and voice, Whisper/sherpa-onnx, Gemma 4 E2B at ~25–52 tok/s on flagships, Piper/Kokoro/Phonon TTS) is free per minute but weaker and more robotic; worth having as an offline fallback only.
- **Rust/Go:** not needed. The audio path is native Kotlin with 20 ms frames, which matches Google's guidance; the latency is network + model.
- **Public reachability:** Indian mobile SIMs sit behind CGNAT (no static IP). Options for the MCP connector on the phone: Cloudflare Tunnel (recommended), Tailscale Funnel (CLI needed; uncertain on Android), or a broadband static IP (₹2k–18k/yr) with port forwarding.

