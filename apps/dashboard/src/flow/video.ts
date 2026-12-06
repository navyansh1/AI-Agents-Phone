import tall from "./flow-tall.mp4";
import wide from "./flow-wide.mp4";

// The Peach glow background as a pre-rendered loop (forward then backward, 24 s, 30 fps), the same one the app plays.
// The browser decodes it in hardware, a fraction of the cost of the live FeralUI engine. Portrait windows get the
// tall cut, everything else the wide one. After IDLE_MS without input the speed eases down and it pauses; the next
// touch, scroll, key or mouse move eases it back from the same frame. Reduced motion shows one still frame.
// Re-render with scripts/render-flow-video.mjs; numbers in docs/PERFORMANCE.md.
const IDLE_MS = 30_000;
const RAMP_MS = 1400;
const MIN_RATE = 0.0625; // the lowest rate browsers accept
const EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchstart"] as const;

/** Adds the background video to `host` (an absolutely filled box) and returns a clean-up function. */
export function mountFlowVideo(host: HTMLElement, onReady?: () => void) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const portrait = matchMedia("(orientation: portrait)");
  const video = document.createElement("video");
  // Attributes as well as properties: iOS only autoplays inline video that is marked muted and playsinline.
  for (const name of ["muted", "playsinline", "loop", "disablepictureinpicture"]) video.setAttribute(name, "");
  Object.assign(video, { muted: true, loop: true, playsInline: true, preload: "auto" });
  video.setAttribute("aria-hidden", "true");
  video.style.objectFit = "cover";
  video.addEventListener("loadeddata", () => onReady?.(), { once: true });

  let speed = 0, from = 0, to = 0, t0 = 0, timer = 0, idle = 0;
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / RAMP_MS);
    speed = from + (to - from) * (0.5 - Math.cos(Math.PI * k) / 2);
    video.playbackRate = Math.max(MIN_RATE, speed);
    if (k < 1) timer = window.setTimeout(step, 40);
    else if (to === 0) {
      video.pause();
      // Page CSS can pause its own looping animations too (html.idle).
      document.documentElement.classList.add("idle");
    }
  };
  const go = (target: number) => {
    if (to === target) return;
    clearTimeout(timer);
    from = speed;
    to = target;
    t0 = performance.now();
    if (target > 0) {
      document.documentElement.classList.remove("idle");
      void video.play().catch(() => {});
    }
    step();
  };
  const wake = () => {
    clearTimeout(idle);
    idle = window.setTimeout(() => go(0), IDLE_MS);
    go(1);
  };
  // Rotating swaps the cut and keeps the position (both cuts have the same timing).
  const pick = () => {
    const src = portrait.matches ? tall : wide;
    if (video.getAttribute("src") === src) return;
    const at = video.currentTime;
    video.src = src;
    if (at) video.addEventListener("loadedmetadata", () => (video.currentTime = at), { once: true });
    if (to > 0) void video.play().catch(() => {});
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
    clearTimeout(timer);
    clearTimeout(idle);
    video.pause();
    video.remove();
  };
}
