import tall from "./flow-tall.mp4";
import wide from "./flow-wide.mp4";

// The Peach glow background as a pre-rendered loop (forward then backward, 24 s, 30 fps), the same one the app plays.
// The browser decodes it in hardware, a fraction of the cost of the live FeralUI engine. Portrait windows get the
// tall cut, everything else the wide one, and each cut's first frame shows as a poster until the video plays.
// After IDLE_MS without input it pauses on the current frame; the next touch, scroll, key or mouse move plays on from
// there (no speed ramp: the app showed speed changes stall frames). Reduced motion shows the still frame only.
// Re-render with scripts/render-flow-video.mjs; numbers in docs/PERFORMANCE.md.
const IDLE_MS = 30_000;
const EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchstart"] as const;

/** Adds the background video to `host` (an absolutely filled box) and returns a clean-up function. */
export function mountFlowVideo(host: HTMLElement, onReady?: () => void) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const portrait = matchMedia("(orientation: portrait)");
  const video = document.createElement("video");
  // Attributes as well as properties: iOS only autoplays inline video that is marked muted and playsinline.
  for (const name of ["muted", "playsinline", "loop", "disablepictureinpicture"]) video.setAttribute(name, "");
  Object.assign(video, { muted: true, loop: true, playsInline: true, preload: calm ? "metadata" : "auto" });
  video.setAttribute("aria-hidden", "true");
  video.style.objectFit = "cover";
  video.addEventListener("loadeddata", () => onReady?.(), { once: true });

  let moving = false;
  let idle = 0;
  const setMoving = (on: boolean) => {
    if (on === moving) return;
    moving = on;
    // Page CSS can pause its own looping animations too (html.idle).
    document.documentElement.classList.toggle("idle", !on);
    if (on) void video.play().catch(() => {});
    else video.pause();
  };
  const wake = () => {
    clearTimeout(idle);
    idle = window.setTimeout(() => setMoving(false), IDLE_MS);
    setMoving(true);
  };
  // Rotating swaps the cut and keeps the position (both cuts have the same timing).
  const pick = () => {
    const src = portrait.matches ? tall : wide;
    if (video.getAttribute("src") === src) return;
    // The cut's first frame (8–10 KB) shows until the video plays, so there is never a "loading" moment.
    video.poster = portrait.matches ? "/site/flow-tall.jpg" : "/site/flow-wide.jpg";
    const at = video.currentTime;
    video.src = src;
    if (at) video.addEventListener("loadedmetadata", () => (video.currentTime = at), { once: true });
    if (moving) void video.play().catch(() => {});
  };

  pick();
  host.append(video);
  portrait.addEventListener("change", pick);
  if (!calm) {
    for (const type of EVENTS) addEventListener(type, wake, { passive: true });
    wake();
  }
  return () => {
    document.documentElement.classList.remove("idle");
    for (const type of EVENTS) removeEventListener(type, wake);
    portrait.removeEventListener("change", pick);
    clearTimeout(idle);
    video.pause();
    video.remove();
  };
}
