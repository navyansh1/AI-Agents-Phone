import { readFile, writeFile, mkdir } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const base = JSON.parse(
  await readFile(new URL("config/firebase.json", root), "utf8"),
);
let local = {};
try {
  local = JSON.parse(
    await readFile(new URL("config/firebase.local.json", root), "utf8"),
  );
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const config = {
  ...base,
  ...local,
  apiKey: process.env.FIREBASE_API_KEY || local.apiKey || "",
};
if (process.argv.includes("--required") && !config.apiKey) {
  throw new Error(
    "Set FIREBASE_API_KEY or create ignored config/firebase.local.json before deploying.",
  );
}
const destination = new URL("apps/dashboard/public/", root);
await mkdir(destination, { recursive: true });
await writeFile(
  new URL("firebase-config.json", destination),
  JSON.stringify(config),
  { mode: 0o600 },
);
console.log(
  `Prepared Firebase runtime configuration (${config.apiKey ? "connected" : "preview only"}). No key is logged.`,
);
