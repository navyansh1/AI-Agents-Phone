// Renders the website icon set from apps/dashboard/public/favicon.svg (sun + call handset).
// Needs Google Chrome, Python 3 with Pillow (for the .ico), and puppeteer-core (`npm i --no-save puppeteer-core`,
// pass PUPPETEER_DIR=<that folder> if it isn't in this repo). Run from the repo root: node scripts/render-favicons.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const pub = path.join(root, "apps/dashboard/public");
const puppeteer = createRequire(path.join(process.env.PUPPETEER_DIR || root, "package.json"))("puppeteer-core");
const svg = readFileSync(path.join(pub, "favicon.svg")).toString("base64");
// [file, size, background (null = transparent), share of the canvas the icon fills]
const jobs = [
  ["favicon-16.tmp.png", 16, null, 1], ["favicon-32.tmp.png", 32, null, 1], ["favicon-48.png", 48, null, 1], ["favicon-96.png", 96, null, 1],
  ["apple-touch-icon.png", 180, "#241e28", 0.78], // iOS fills transparency with black, so it sits on plum
  ["icons/icon-192.png", 192, null, 1], ["icons/icon-512.png", 512, null, 1],
  ["icons/icon-maskable-512.png", 512, "#241e28", 0.62], // Android masks keep the middle ~80%
];
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage();
for (const [file, size, bg, share] of jobs) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  const s = Math.round(size * share), o = Math.round((size - s) / 2);
  await page.setContent(`<body style="margin:0;width:${size}px;height:${size}px;background:${bg ?? "transparent"}"><img src="data:image/svg+xml;base64,${svg}" style="position:absolute;left:${o}px;top:${o}px;width:${s}px;height:${s}px"></body>`);
  await page.screenshot({ path: path.join(pub, file), omitBackground: !bg });
}
await browser.close();
// favicon.ico with 16, 32 and 48 px inside, then drop the temporary PNGs.
execFileSync("python3", ["-c", `
from PIL import Image; import os
p='${pub}'
Image.open(p+'/favicon-48.png').save(p+'/favicon.ico', sizes=[(16,16),(32,32),(48,48)], append_images=[Image.open(p+'/favicon-16.tmp.png'), Image.open(p+'/favicon-32.tmp.png')])
os.remove(p+'/favicon-16.tmp.png'); os.remove(p+'/favicon-32.tmp.png')
`], { stdio: "inherit" });
console.log("icons written to", pub);
