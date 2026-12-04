# Test plan

## Checks that do not make calls

```sh
nvm use
npm ci
npm run check
npm test
npm run build
```

The core tests cover destination validation, command expiry, CSV quoting/multiline rows, accurate connection metrics, stale device status and escaped exports. For Firebase isolation tests use `npm run test:rules`. This starts only a local Firestore emulator with a demo project.

In the dashboard use **Explore the preview** to inspect sample conversations. Verify call search, direction filters, detail/transcript view, CSV export, device setup, settings and narrow-screen layout. Preview mode cannot send real commands.

In the installed app, open Settings and deny/grant each runtime permission. Return from Android special-access screens and confirm status refreshes. Verify the version/build/OTA information and follow [the OTA acceptance test](UPDATES.md). Check text readability over the shared background in both app and portal.

## Physical Samsung qualification

Use a separate phone owned by a consenting tester. Do not start with customers.

1. Verify one ordinary outgoing and incoming BSNL call in Samsung's stock dialer. Confirm the recharge is active.
2. Pair ADB and inspect the exact model, Android API, CPU, SIM and telephony audio policy. ADB permission checks and visible Telephony Rx/Tx routes are preliminary evidence only.
3. Install the EAS preview APK, save configuration, set the default-dialer role, grant permissions and start the ADB helper.
4. Add the tester's full E.164 number to the app's local allowlist, start the agent and tap **Place a qualification call**. This action makes a real carrier call only after its confirmation dialog.
5. The tester answers, confirms the AI disclosure, then says an unpredictable phrase. Check that the on-phone model and dashboard transcript receive the correct words. Speak from the remote test handset; physical microphone/speaker bleed is not a successful digital bridge test.
6. Confirm the remote handset hears a meaningful model response. A helper `ready` message, nonzero PCM, an ACTIVE Telecom state or a preferred audio device alone does not prove this.
7. Test interruption: start speaking while the AI speaks. Queued speech should clear and the agent should respond to the interruption.
8. End the call from each side. Verify actual duration, Telecom outcome, transcript and summary. Failed/busy/missed calls must not appear as completed conversations.
9. Only after both directions pass, tick the two qualification checkboxes. Auto-answer and remote outgoing tasks are otherwise blocked. OS updates require requalification.

## Reliability matrix

| Scenario                                        | Expected result                                                                                |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Screen locked for 30 minutes                    | Incoming and queued test calls still work while explicitly started service remains alive       |
| Incoming call                                   | Native answer/reject screen and call notification; auto-answer only when enabled and qualified |
| No answer / busy / rejected                     | Correct non-connected outcome; no fabricated transcript or summary                             |
| Invalid number / service code / not allowlisted | No call placed; actionable failed task                                                         |
| Lost default-dialer role                        | Dial attempt fails with an explanation                                                         |
| No SIM / selected SIM absent                    | Dial attempt fails before Telecom call placement                                               |
| Wrong Gemini key / model / quota                | Explicit model failure, AI call ends rather than remaining silent                              |
| Wi-Fi or mobile-data loss                       | AI call terminates on bridge/model failure; stored events sync when network returns            |
| Barge-in                                        | Pending playback is flushed                                                                    |
| Long call / daily cap / outside hours           | On-device duration/count/hour limit enforced                                                   |
| Remote stop                                     | Service and active AI call stop once the online phone receives the command                     |
| Force-stop                                      | App must be reopened; dashboard becomes offline once heartbeat expires                         |
| Reboot                                          | Reminder notification; manually restart helper and agent; no automatic-dial replay             |
| Repeated/stale command                          | Claimed transactionally or expired; no automatic second attempt                                |
| Account A versus account B                      | Neither workspace can read or modify the other's records                                       |
| Bluetooth headset / Samsung recorder enabled    | Qualify separately; competing audio clients may break routing                                  |
| Hindi / Tamil / English                         | Confirm accent recognition and natural replies with real speakers                              |
| 4+ hours charging                               | Inspect battery temperature, signal, Wi-Fi/data handover and missed-command counts             |

## Acceptance boundary

A successful APK build and functioning dashboard are not end-to-end acceptance. Production readiness requires a repeatable two-way test on the actual handset, locked-screen tests, failure recovery tests and a compliant carrier setup. Keep a record of model, Android build fingerprint, SIM/carrier, firmware, and each passed/failed test without storing unnecessary personal identifiers.
