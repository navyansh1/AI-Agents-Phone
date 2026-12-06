# Performance: battery, heat and the Peach glow background

Measured on the Samsung Galaxy S25 FE (Exynos 2400e, 10 cores, 120 Hz screen) over Wireless debugging, 6 December 2026.

## Summary

- **The agent itself is cheap.** With the app in the background and no call, `com.navy.phoneagent` sits at 0–0.5% CPU. It only wakes for calls and commands.
- **The heat came from the animated background.** Builds 9–10 (OTA) ran the website's Flow engine inside a WebView on every app screen. That engine repaints every pixel in JavaScript on every frame, and requestAnimationFrame runs at 120 Hz on this phone. The phone's skin sensor reached 40 °C (thermal status 1, "light") while the app was open.
- **Build 11 plays a video instead.** The same animation is pre-rendered once into a 3.6 MB H.264 loop (`apps/mobile/assets/flow.mp4`). The phone's hardware decoder plays it in a native view. It pauses when the app is in the background, after 30 s without a touch, and when Reduce Motion is on.

## Measurements

CPU is `adb shell top -b -d 3 -n 3 -p <pids>`; 100% = one core fully busy (the phone has 10). Temperatures are from `dumpsys thermalservice`.

### In the app (build 10 + OTA, WebView Flow background)

| Process | CPU |
|---|---|
| App (`com.navy.phoneagent`, JS + UI) | 101–103% |
| WebView renderer (Flow engine) | 113–115% |
| surfaceflinger (compositing) | 19% |
| **Total** | **≈ 235%**, skin 37.7–40 °C |

Right after the owner went to the home screen, one sample still showed the renderer at 96% and the app at 20%. Later samples were 0% for both: the WebView pause on background works, just not instantly.

### Same engine in Chrome on the phone (to test options)

Renderer + GPU process + surfaceflinger, from `measure.sh` (Chrome serving the page over the LAN):

| Variant | CPU |
|---|---|
| Uncapped (what the app did) | ≈ 163% |
| 30 fps cap | ≈ 109% |
| 20 fps cap | ≈ 84% |
| 20 fps, half-resolution canvas | ≈ 77% |
| 15 fps, half-resolution canvas | ≈ 70% |
| 15 fps, half-resolution, no grain overlay | ≈ 71% (grain costs nothing) |
| Paused | ≈ 8% |
| **Pre-rendered MP4 in a `<video>`** | **≈ 58%**, mostly Chrome's own compositing |
| Same MP4 in Samsung's native video player | player 30% (its UI), codec 22%, surfaceflinger 25% |

Capping the frame rate helps but never gets below ~70%, because each frame is still a full JavaScript repaint. A video costs almost nothing to decode: the work moves to the hardware codec.

### Agent idle

App in the background, no call: 0.0–0.5% CPU, about 410 MB RSS (React Native and Hermes stay loaded so the agent can react instantly).

## What changed in build 11

1. **`HazeBackground.tsx` uses `expo-video`** (`useVideoPlayer` + `VideoView`). Settings and why:
   - `surfaceType="surfaceView"`: the video goes to its own hardware layer, which the display compositor blends directly. No extra GPU copy each frame like a TextureView needs.
   - `useExoShutter={false}`: no black shutter flash before the first frame.
   - `contentFit="cover"` on a 720×1560 source: on phones up to ~1080 px wide it upscales by at most 1.5×. The picture is soft, blurred colour fields with grain, so scaling isn't visible. Bigger tablets would show softer grain, but no blocks.
   - The player is `loop`, `muted`, `audioMixingMode="mixWithOthers"` and `keepScreenOnWhilePlaying=false`. It never takes audio focus from a call and never keeps the screen awake.
   - The plugin is set with `supportsBackgroundPlayback: false` and `supportsPictureInPicture: false`, so there's no media service and no notification.
   - Native gradient blobs are drawn until `onFirstFrameRender`, so there's never a blank screen.
2. **Pausing rules** (`still = reduced || !active || (live && !awake)`):
   - App in the background → `pause()`.
   - No touch for 30 s → `pause()`. Any touch on the root view (`noteTouch()` from `onStartShouldSetResponderCapture` in `_layout.tsx`) resumes it.
   - Reduce Motion on → the native static gradient only.
3. **The WebView and `src/flowHtml.ts` are gone.** The ~650 KB inline engine page and its renderer process are no longer started at all.

Expected cost with the video playing: about 15–20% for decode and display, versus ≈235% before. Verify on the phone after installing (`top` as above, with the app open on Home).

## Re-rendering the video

`node scripts/render-flow-video.mjs [frames=240] [fps=20] [dpr=2]` (from the repo root; needs Chrome, ffmpeg and puppeteer-core, see the script header). Set `OUT=<path>` to write somewhere else for a test.

How it works:
- It bundles `apps/mobile/flow/entry.jsx` (which imports the website's `SolarFlare.jsx`) into one page.
- It replaces `requestAnimationFrame` with a queue that it steps by hand at exact times. That makes each frame deterministic, however slow headless Chrome is.
- Time advances by `base·(π/2)·sin(π(k+½)/N)` per frame. Speed eases to zero at both ends, so playing the frames forward and then backward loops with no visible bounce. 240 frames give 478 in the loop (23.9 s at 20 fps).
- Encode: `libx264 -preset veryslow -crf 18 -tune grain -pix_fmt yuv420p -profile:v high -level 4.1 -g 40 -movflags +faststart -an`. That's about 1.2 Mbit/s and decodes in hardware on any Android phone from the last ten years. `-tune grain` keeps the film grain from turning into blocks.
- A new `flow.mp4` can ship **by OTA**: it's an asset loaded by JS, not part of the native fingerprint. Adding the `expo-video` module is what needed the APK.

## Website (dialsonic.web.app)

The landing page uses the same Flow engine live. `SolarFlare.jsx` now caps it at **24 fps on touch screens and 30 fps elsewhere** (`globalThis.__flowFps` overrides) and schedules with `setTimeout` + rAF. It also pauses when the tab is hidden. In Chrome on the phone that's under ≈109% (the 30 fps figure), versus ≈163% uncapped. That's fine for a page someone looks at for a minute, so the website keeps the live engine.

## Things tried or considered

- **Lower canvas resolution** (`__flowScale`): small saving (84% → 77%) and visibly blurrier. Not used.
- **Removing the grain overlay** (CSS `mix-blend-mode: overlay`): no measurable saving. Kept.
- **`renderToHardwareTextureAndroid` on the WebView:** adds a pass for a view that changes every frame. Removed.
- **Native shader (Skia / AGSL)** to draw the effect on the GPU: would be cheap, but means rewriting the engine and can't match the website exactly. The video gives the identical look for less work.
- **Lottie / animated WebP:** heavier to decode than H.264 at this size, and no hardware decode.
- What large apps do, for example Gemini's glow: native shaders or pre-rendered video with hardware decode, paused when not visible. Android's guidance is the same: keep continuous animation off the CPU, use SurfaceView for video, and stop when hidden.

## Calls

- Call audio runs through the ADB-shell helper (`ShellAudio.kt`): 16 kHz mono capture with a 6.4 KB (200 ms) minimum buffer; playback at 48 kHz stereo with a 19.2 KB (100 ms) buffer. The AI screen stays dark for AI-handled calls, so the video background is never running during them.
- The last 10 call records (5–6 Dec) all ended with normal disconnect causes (`LOCAL`, `NORMAL`, `INCOMING_MISSED` for two calls before auto-answer was restored). There were no call errors and no summary failures.
- Voice detection on the phone sent 7–54% of each call's audio to Gemini (only speech). Gemini Live bills silence too, so this is the biggest cost saving per call.
- First-word latency isn't recorded per call yet. Measuring it on the phone would need a timestamp when the caller stops speaking and one for the first audio byte back from Gemini (a possible addition to the call doc).
