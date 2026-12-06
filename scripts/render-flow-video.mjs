// Renders the Peach glow background (the website's Flow engine) into apps/mobile/assets/flow.mp4.
// The app plays that file in a native, muted loop instead of running the engine live (see docs/PERFORMANCE.md).
//
// Needs: Google Chrome, ffmpeg, and puppeteer-core (`npm i --no-save puppeteer-core` anywhere, then pass
// PUPPETEER_DIR=<that folder> if it isn't in this repo's node_modules).
// Run from the repo root:  node scripts/render-flow-video.mjs [frames=360] [fps=30] [dpr=2]
// 360 forward frames at 30 fps play forward then backward: 718 frames, 23.9 s, seamless.
import { createRequire } from "node:module";
import { mkdtemp, mkdir, writeFile, symlink } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

const [n = "360", fps = "30", dpr = "2"] = process.argv.slice(2);
const N = +n, base = 1000 / +fps;
const root = process.cwd();
const req = createRequire(path.join(process.env.PUPPETEER_DIR || root, "package.json"));
const { build } = createRequire(path.join(root, "package.json"))("esbuild");
const puppeteer = req("puppeteer-core");
const out = process.env.OUT || path.join(root, "apps/mobile/assets/flow.mp4");
const work = await mkdtemp(path.join(process.env.TMPDIR || tmpdir(), "flow-"));

// 1. Bundle the engine into one page. requestAnimationFrame is replaced by a queue we step by hand,
//    so every frame is rendered at an exact time no matter how slow the headless browser is.
const js = (await build({ entryPoints: ["apps/mobile/flow/entry.jsx"], bundle: true, minify: true, format: "iife", write: false,
  define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" }, legalComments: "none" })).outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const stub = `<script>window.__flowFps=${+fps};const Q=[];window.requestAnimationFrame=(f)=>(Q.push(f),Q.length);window.cancelAnimationFrame=()=>{};window.__qlen=()=>Q.length;window.__step=(t)=>{const a=Q.splice(0);a.forEach((f)=>f(t));return a.length};</script>`;
await writeFile(path.join(work, "index.html"), `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#241e28;overflow:hidden}#f{position:fixed;inset:0}#f>*{position:absolute!important;inset:0;width:100%!important;height:100%!important}</style>${stub}</head><body><div id="f"></div><script>${js}</script></body></html>`);

// 2. Step the engine. Speed follows a sine so motion eases to a stop at both ends; that makes the
//    forward-then-backward loop seamless (no visible bounce).
const frames = path.join(work, "frames");
await mkdir(frames);
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage();
// VW/VH set the CSS viewport: 360x780 (default) is the portrait loop for phones; 960x540 the landscape one for the website.
await page.setViewport({ width: +(process.env.VW || 360), height: +(process.env.VH || 780), deviceScaleFactor: +dpr });
await page.goto("file://" + path.join(work, "index.html"), { waitUntil: "load" });
await new Promise((r) => setTimeout(r, 1500));
let t = 1000;
await page.evaluate((t) => window.__step(t), t);
for (let k = 0; k < N; k++) {
  t += base * (Math.PI / 2) * Math.sin((Math.PI * (k + 0.5)) / N);
  await page.waitForFunction(() => window.__qlen() > 0, { polling: 5 });
  await page.evaluate((t) => window.__step(t), t);
  await page.screenshot({ path: path.join(frames, `f${String(k).padStart(4, "0")}.png`) });
}
await browser.close();

// 3. Palindrome sequence (0..N-1, then N-2..1) and encode. -tune grain keeps the film grain from
//    turning into blocks; CRF 18 at 720x1560 is ~1.2 Mbit/s, plays on any hardware H.264 decoder.
const seq = path.join(work, "seq");
await mkdir(seq);
const order = [...Array(N).keys(), ...Array.from({ length: N - 2 }, (_, i) => N - 2 - i)];
await Promise.all(order.map((k, i) => symlink(path.join(frames, `f${String(k).padStart(4, "0")}.png`), path.join(seq, `s${String(i).padStart(4, "0")}.png`))));
execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-framerate", fps, "-i", path.join(seq, "s%04d.png"),
  "-c:v", "libx264", "-preset", "veryslow", "-crf", "18", "-tune", "grain", "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1",
  "-g", String(2 * +fps), "-movflags", "+faststart", "-an", out], { stdio: "inherit" });
console.log("wrote", out, `(${order.length} frames, work files in ${work})`);
