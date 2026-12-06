import "./site.css";
import flowVideo from "./flow.mp4";

// Background flow. Phones play the same pre-rendered loop as the app (hardware video decode, a fraction of the CPU);
// bigger screens run the live FeralUI engine, loaded after first paint. Both glide to rest after IDLE_MS without
// input and glide back on the next touch, scroll, key or mouse move. See docs/PERFORMANCE.md.
const IDLE_MS = 30_000;
const RAMP_MS = 1400;
const flow = document.getElementById("flow");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const phone = matchMedia("(pointer: coarse) and (orientation: portrait)").matches;

/** Eases a 0..1 speed to 0 when idle and back to 1 on activity; `park`/`unpark` stop and restart the work. */
function easeWhenIdle(apply: (speed: number) => void, park: () => void, unpark: () => void) {
  let speed = 1, from = 1, to = 1, t0 = 0, timer = 0, idle = 0;
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / RAMP_MS);
    speed = from + (to - from) * (0.5 - Math.cos(Math.PI * k) / 2);
    // Never hand 0 to a waking engine, or it would park again on its first frame.
    apply(to > 0 ? Math.max(speed, 0.001) : speed);
    if (k < 1) timer = window.setTimeout(step, 40);
    else if (to === 0) park();
  };
  const go = (target: number) => {
    if (to === target) return;
    clearTimeout(timer);
    from = speed;
    to = target;
    t0 = performance.now();
    if (target > 0) {
      apply(Math.max(speed, 0.001));
      unpark();
    }
    step();
  };
  const wake = () => {
    clearTimeout(idle);
    idle = window.setTimeout(() => go(0), IDLE_MS);
    go(1);
  };
  for (const type of ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchstart"])
    addEventListener(type, wake, { passive: true });
  wake();
}

if (flow && phone) {
  const video = document.createElement("video");
  Object.assign(video, { muted: true, loop: true, playsInline: true, autoplay: !calm, preload: "auto", disablePictureInPicture: true });
  video.setAttribute("aria-hidden", "true");
  video.src = flowVideo;
  video.addEventListener(calm ? "loadeddata" : "playing", () => flow.classList.add("ready"), { once: true });
  flow.append(video);
  if (!calm)
    easeWhenIdle(
      (speed) => (video.playbackRate = Math.max(0.0625, speed)),
      () => video.pause(),
      () => void video.play().catch(() => {}),
    );
} else if (flow) {
  const start = () =>
    void import("./haze").then(({ mountHaze }) => {
      mountHaze(flow);
      const g = globalThis as { __flowEase?: number; __flowWake?: (() => void) | null };
      easeWhenIdle(
        (speed) => (g.__flowEase = speed),
        () => {},
        () => g.__flowWake?.(),
      );
    });
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1200 });
  else setTimeout(start, 300);
}

// Waveform for "Silence costs nothing": speech stretches are lit (sent), pauses stay grey (kept on the phone).
const vad = document.getElementById("vad");
if (vad) {
  const count = window.innerWidth < 640 ? 64 : 96;
  const speech = [
    [0.04, 0.2],
    [0.3, 0.42],
    [0.55, 0.62],
    [0.72, 0.93],
  ];
  for (let i = 0; i < count; i++) {
    const x = i / count;
    const on = speech.some(([a, b]) => x >= a && x <= b);
    const bar = document.createElement("i");
    // Pseudo-random but stable heights: loud for speech, low hiss for silence.
    const wobble = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    bar.style.setProperty("--h", String(on ? 35 + wobble * 65 : 6 + wobble * 10));
    bar.style.setProperty("--d", (wobble * 1.3).toFixed(2));
    if (on) bar.className = "on";
    vad.append(bar);
  }
}

// Fade sections in as they scroll into view.
const items = document.querySelectorAll(".reveal");
if (!("IntersectionObserver" in window)) items.forEach((el) => el.classList.add("in"));
else {
  const seen = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        seen.unobserve(e.target);
      }),
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
  );
  items.forEach((el) => seen.observe(el));
}

// Pricing calculator. Typical stack per minute (₹, at ₹94/$): Vapi platform $0.05, Deepgram Nova-3
// multilingual $0.0058, LLM ~$0.01, ElevenLabs Flash ~$0.018, Twilio India mobile $0.0496; number ₹500/mo.
// DialSonic: Gemini ~₹2/min; SIM: Airtel ₹1,849/yr voice + SMS (₹154/mo) on Wi-Fi, or ~₹299/28 days with data (₹325/mo).
const mins = document.getElementById("mins") as HTMLInputElement | null;
if (mins) {
  const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
  const $ = (id: string) => document.getElementById(id)!;
  const rate = { platform: 4.7, stt: 0.55, llm: 0.94, tts: 1.69, phone: 4.66 };
  const render = () => {
    const m = Number(mins.value);
    const data = (document.querySelector<HTMLInputElement>('input[name="net"]:checked')?.value ?? "wifi") === "data";
    const sim = data ? 325 : 154;
    const voice = (rate.stt + rate.llm + rate.tts) * m;
    const them = voice + rate.platform * m + rate.phone * m + 500;
    const us = 2 * m + sim;
    mins.style.setProperty("--p", ((m - 100) / (20000 - 100)) * 100 + "%");
    $("minsOut").textContent = m.toLocaleString("en-IN");
    $("netHint").textContent = data
      ? `About ₹299 per 28 days: calls, SMS and 1.5 GB/day. You’d use about ${((m * 2.5) / 1024).toFixed(1)} GB.`
      : "Voice + SMS plan (Airtel ₹1,849 a year) and the Wi-Fi you already have.";
    $("save").textContent = inr(them - us);
    $("year").textContent = inr((them - us) * 12);
    $("times").textContent = (them / us).toFixed(1) + "×";
    $("themTotal").textContent = inr(them);
    $("usTotal").textContent = inr(us);
    $("usBar").style.setProperty("--w", Math.max(3, (us / them) * 100) + "%");
    const row = (label: string, a: string, b: string) => `<tr><th>${label}</th><td>${a}</td><td>${b}</td></tr>`;
    $("mathRows").innerHTML =
      row("AI voice", `${inr(voice)}<small>STT + LLM + TTS</small>`, `${inr(2 * m)}<small>Gemini Live</small>`) +
      row("Platform", inr(rate.platform * m), "₹0<small>your phone</small>") +
      row("Phone line", `${inr(rate.phone * m + 500)}<small>per minute + number</small>`, `${inr(sim)}<small>${data ? "SIM with data" : "SIM, Wi-Fi"}</small>`) +
      row("Total", inr(them), inr(us));
  };
  mins.addEventListener("input", render);
  document.querySelectorAll('input[name="net"]').forEach((r) => r.addEventListener("change", render));
  render();
}

// Desktop arrows for the screenshot carousel.
const gallery = document.querySelector<HTMLElement>(".gallery");
document.querySelectorAll<HTMLButtonElement>(".arrows button").forEach((b) =>
  b.addEventListener("click", () => gallery?.scrollBy({ left: Number(b.dataset.dir) * 560, behavior: "smooth" })),
);
