import "./site.css";
import { mountFlowVideo } from "../flow/video";

// Background: the Peach glow loop as a video on every screen (src/flow/video.ts), eased to rest when idle.
// The first frame is already on screen as a CSS background (poster), so the video starts downloading right away
// (about 0.6 MB) and simply takes over from that same frame.
const flow = document.getElementById("flow");
if (flow) mountFlowVideo(flow, () => flow.classList.add("ready"));

// Everything below runs after the first screen is drawn: none of it is above the fold.
const later = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));

// Waveform for "Silence costs nothing": speech stretches are lit (sent), pauses stay grey (kept on the phone).
const vad = document.getElementById("vad");
if (vad) later(() => {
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
});

// Once the first screen is up, fetch the app screenshots too (about 200 KB on phones), so the gallery is ready
// before anyone scrolls to it instead of loading as it arrives.
addEventListener("load", () =>
  later(() => document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = "eager"))),
);

// Menu links: draw every section once before the jump, so sections that were skipped (content-visibility)
// have their real heights and the smooth scroll lands on the right spot. The heights are remembered afterwards.
document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) =>
  a.addEventListener("click", () => {
    document.documentElement.classList.add("full");
    setTimeout(() => document.documentElement.classList.remove("full"), 2000);
  }),
);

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
    // Start just before a section scrolls in, so it's already there when it arrives.
    { rootMargin: "0px 0px 12% 0px", threshold: 0 },
  );
  items.forEach((el) => seen.observe(el));
}

// Pricing calculator. Typical stack per minute (₹, at ₹94/$): Vapi platform $0.05, Deepgram Nova-3
// multilingual $0.0058, LLM ~$0.01, ElevenLabs Flash ~$0.018, Twilio India mobile $0.0496; number ₹500/mo.
// DialSonic: Gemini ~₹2/min; SIM: Airtel ₹1,849/yr voice + SMS (₹154/mo) on Wi-Fi, or ~₹299/28 days with data (₹325/mo).
const mins = document.getElementById("mins") as HTMLInputElement | null;
if (mins) later(() => {
  const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
  const $ = (id: string) => document.getElementById(id)!;
  const rate = { platform: 4.7, stt: 0.55, llm: 0.94, tts: 1.69, phone: 4.66 };
  const render = () => {
    const m = Number(mins.value);
    const data = true /* phones run on mobile data */;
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
  // The left column stays centred beside the results and glides when "See the math" opens or closes.
  const calcIn = document.querySelector<HTMLElement>(".calc-in");
  const calcOut = document.querySelector<HTMLElement>(".calc-out");
  const centre = () => {
    if (!calcIn || !calcOut) return;
    const side = getComputedStyle(calcIn.parentElement!).gridTemplateColumns.split(" ").length > 1;
    const offset = side ? Math.max(0, (calcOut.offsetHeight - calcIn.offsetHeight) / 2) : 0;
    calcIn.style.transform = offset ? `translateY(${offset}px)` : "";
  };
  document.querySelector(".math")?.addEventListener("toggle", centre);
  addEventListener("resize", centre);
  requestAnimationFrame(centre);
  mins.addEventListener("input", render);
  document.querySelectorAll('input[name="net"]').forEach((r) => r.addEventListener("change", render));
  render();
});

// Desktop arrows for the screenshot carousel.
const gallery = document.querySelector<HTMLElement>(".gallery");
document.querySelectorAll<HTMLButtonElement>(".arrows button").forEach((b) =>
  b.addEventListener("click", () => gallery?.scrollBy({ left: Number(b.dataset.dir) * 560, behavior: "smooth" })),
);
