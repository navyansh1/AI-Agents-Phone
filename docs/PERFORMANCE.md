# Performance: battery, heat and the Peach glow background

Measured on the Samsung Galaxy S25 FE (Exynos 2400e, 10 cores, 120 Hz screen) over Wireless debugging, 6 December 2026.

## Summary

- **The agent itself is cheap.** With the app in the background and no call, `com.navy.phoneagent` sits at 0–0.5% CPU. It only wakes for calls and commands.
- **The heat came from the animated background.** Builds 9–10 (OTA) ran the website's Flow engine inside a WebView on every app screen. That engine repaints every pixel in JavaScript on every frame, and requestAnimationFrame runs at 120 Hz on this phone. The phone's skin sensor reached 40 °C (thermal status 1, "light") while the app was open.
- **Build 11 plays a video instead.** The same animation is pre-rendered once into a 3.9 MB, 30 fps H.264 loop (`apps/mobile/assets/flow.mp4`). The phone's hardware decoder plays it in a native view. It pauses when the app is in the background and with Reduce Motion on. After 30 s without a touch it eases to a stop, and it eases back in on the next touch.
- **Every other endless animation rests too.** The Start agent button's colour flow, the running glow and the Ready breathing all glide to a stop when idle (`src/idle.ts`, `useDriftClock` in `src/motion.tsx`). The button flow had been running even while the button was disabled and invisible.
- **How to read the numbers:** `top` counts each core as 100%, and the phone has 10 cores. "36%" is about a third of one core, roughly 3–4% of the whole phone.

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

### In the app (build 11, video background), measured 6 Dec evening

Build 11 as installed (20 fps video, before the idle fixes for the other animations), Home open, agent paused:

| Thread or process | Video playing | After 30 s idle |
|---|---|---|
| ExoPlayer playback + MediaCodec loop + HwBinder (in the app) | ≈ 22% | 0% |
| Hardware decoder service (`media.c2`) | ≈ 14% | ≈ 5% |
| App main thread + RenderThread | ≈ 26% | ≈ 28% (button colour flow, see below) |
| surfaceflinger | ≈ 26% | ≈ 11% |

- The video itself costs ≈ 36% of one core, about the same as any app playing video (YouTube included). That's ≈ 3.6% of the phone.
- The main-thread cost that stayed after idle was the Start agent button's three Reanimated colour pools. They were set to repeat forever and kept animating while the button was disabled at opacity 0. Now they, the running glow and the Ready breathing all use `useDriftClock`, which eases its speed to 0 and turns the frame callback off. Measure again after the OTA that carries this.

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
2. **Pausing rules:**
   - App in the background → `pause()` at once (nothing is on screen).
   - No touch for 30 s → `pause()` on the current frame. Any touch on the root view (`noteTouch()` from `onStartShouldSetResponderCapture` in `_layout.tsx`) → `play()` from that frame; because the file plays forward then backward, the motion carries on in the same direction.
   - A speed ramp (1 → 0.08 over 1.4 s, and back) was tried and removed. ExoPlayer resets its frame timing on every speed change, so during the ramp no new frames reached the display for about 1.5 s, then it jumped to full speed (measured with `dumpsys SurfaceFlinger --latency` on the video layer and a screen recording). With a plain pause/play, a screen recording shows motion from the tap at a steady 30 fps.
   - Reduce Motion on → the native static gradient only.
3. **The WebView and `src/flowHtml.ts` are gone.** The ~650 KB inline engine page and its renderer process are no longer started at all.

Measured cost with the video playing: see the build 11 table above (≈ 36% of one core for the video, versus ≈ 235% for the old engine).

### Resume after a long time away (fixed 6 Dec, OTA)

**What went wrong**
- Reopening the app after about 40 minutes in the background left the video still. The player had gone to `ERROR` ("Unexpected runtime error") on the first play after resume, likely because Android took back the hardware decoder.
- The first fix reloaded the same player in place. A second failure showed that calls into a broken player made it re-send its state to Android thousands of times. Android logged "Too many transaction errors", and the app ran at about 137% CPU with no video, which is what made it feel laggy.

**Design now**, following ExoPlayer's own advice to release in the background and recreate on resume:
- `FlowVideo` holds one player for one stay on screen. It's mounted only while the app is in front, so going to the background releases the player along with its decoder and memory.
- Coming back creates a fresh player at the saved position (`timeUpdate` every second keeps `resumeAt` current), then eases in.
- A player that reports `error` is never touched again. The parent drops it, shows the gradient, and tries a new one after 4 s, up to 3 times; a good first frame resets the count.

**Checked on the phone (21:30)**
- App CPU went from about 137% to 5%, and 0% on the home screen.
- Home and back created a new player, the video played (frames changing), and it rested again 30 s later at 3.5%.

Side note: expo-video always registers a basic `MediaSession` for the player, so Android may route headset play/pause buttons to it while it's the latest session. It's harmless while paused in the background; removing it would need a patched expo-video in a future APK.

### Frame rate: 30 fps

- **Even cadence:** a frame rate the screen refresh doesn't divide evenly judders (24 fps on 60 Hz alternates 2 and 3 refreshes per frame). 30 fps divides 60, 90 and 120 Hz evenly. 20 fps is uneven on 90 Hz, and 60 fps is uneven on 90 Hz.
- **Cost:** decode and compositing scale with frames per second. 30 fps is 1.5× the 20 fps work; 60 fps would be 2× that again, for slow blurred colour that looks the same.
- **File size:** 20 fps 3.6 MB, 30 fps 3.9 MB, 60 fps 5.1 MB (same CRF 18).
- General guidance for background video is 24–30 fps, with 60 fps adding size without benefit ([Cloudinary](https://cloudinary.com/guides/video-formats/video-frame-rates-explained-along-with-tips-for-picking-the-right-fps), [SitePoint](https://www.sitepoint.com/10-guidelines-better-website-background-videos/), [RTINGS on cadence](https://www.rtings.com/tv/learn/research/motion-cadence)).

## Re-rendering the video

`node scripts/render-flow-video.mjs [frames=360] [fps=30] [dpr=2]` (from the repo root; needs Chrome, ffmpeg and puppeteer-core, see the script header). `OUT=<path>` writes somewhere else; `VW`/`VH` set the viewport (default 360×780 portrait; `VW=960 VH=540` for the website's wide cut).

How it works:
- It bundles `apps/mobile/flow/entry.jsx` (which imports the website's `SolarFlare.jsx`) into one page.
- It replaces `requestAnimationFrame` with a queue that it steps by hand at exact times. That makes each frame deterministic, however slow headless Chrome is.
- Time advances by `base·(π/2)·sin(π(k+½)/N)` per frame. Speed eases to zero at both ends, so playing the frames forward and then backward loops with no visible bounce. 360 frames give 718 in the loop (23.9 s at 30 fps).
- Encode: `libx264 -preset veryslow -crf 18 -tune grain -pix_fmt yuv420p -profile:v high -level 4.1 -g 60 -movflags +faststart -an`. That's about 1.2 Mbit/s and decodes in hardware on any Android phone from the last ten years. `-tune grain` keeps the film grain from turning into blocks.
- A new `flow.mp4` can ship **by OTA**: it's an asset loaded by JS, not part of the native fingerprint. Adding the `expo-video` module is what needed the APK.

## Website (dialsonic.web.app)

The landing page and the web dashboard play the same loop as a `<video>` background (`apps/dashboard/src/flow/video.ts`), on every screen size:
- **Cuts:** `flow-tall.mp4` (540×1170) for portrait windows and `flow-wide.mp4` for landscape ones, both 30 fps, CRF 22, with `object-fit: cover`. Rotating swaps the cut and keeps the position.
- **Idle rest:** after 30 s without a mouse move, touch, scroll or key, `playbackRate` eases down to 0.0625 over 1.4 s, then the video pauses. The next input eases it back from the same frame. Reduced motion shows one still frame.
- **Loading:** it starts after first paint (`requestIdleCallback`), with the CSS haze showing until the first frame. The live engine (`SolarFlare.jsx`, a 520 KB chunk) is no longer loaded by the site at all; it stays in the repo for re-rendering the video.
- **Measured before the switch:** in Chrome on the phone, the live engine took ≈ 109% at 30 fps and ≈ 163% uncapped; the video took ≈ 58%, mostly Chrome's own compositing.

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
