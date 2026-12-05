import { createServer } from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import * as XLSX from "xlsx";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { batchReport, compileKnowledge, extractText, runSkill, skillsFor } from "./skills.js";
import { cronAll, featuresOf } from "./features.js";
import { registerTools } from "./tools.js";
import { ask, chatHistory } from "./agent.js";

// Remote MCP endpoint for Claude (claude.ai connector or `claude mcp add --transport http`).
// Each user creates links in the dashboard; only SHA-256(secret) -> uid is stored in
// connectorTokens. MCP_TOKEN/PHONE_AGENT_UID remain as the owner's fallback link.
const ownerUid = process.env.PHONE_AGENT_UID,
  token = process.env.MCP_TOKEN || "";
initializeApp({
  credential: applicationDefault(),
  projectId: process.env.FIREBASE_PROJECT_ID || "linekeeper-navy-20261205",
});
const db = getFirestore();

const same = (a: string) =>
  token.length >= 32 &&
  a.length === token.length &&
  timingSafeEqual(Buffer.from(a), Buffer.from(token));
async function resolveUid(secret: string) {
  if (!secret) return null;
  if (same(secret)) return ownerUid || null;
  if (!/^[\w-]{32,128}$/.test(secret)) return null;
  const hash = createHash("sha256").update(secret).digest("hex");
  const ref = db.collection("connectorTokens").doc(hash);
  const data = (await ref.get()).data();
  if (!data?.uid) {
    // Links made in the phone app live under users/{uid}/connectors/{hash}.
    const own = (await db.collectionGroup("connectors").where("hash", "==", hash).limit(1).get()).docs[0];
    if (!own) return null;
    void own.ref.update({ lastUsedAt: Date.now() }).catch(() => {});
    return own.ref.parent.parent!.id;
  }
  void ref.update({ lastUsedAt: Date.now() }).catch(() => {});
  return data.uid as string;
}

const json = (res: any, code: number, body: unknown) =>
  res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(body));
const readBody = (req: any, limit = 30_000_000) =>
  new Promise<any>((resolve, reject) => {
    let size = 0; const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => { size += c.length; if (size > limit) reject(Error("Body too large")); else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch (e) { reject(e); } });
  });

// Phone and dashboard routes authenticate with the user's Firebase ID token.
async function appRoutes(req: any, res: any, url: URL) {
  const origin = req.headers.origin || "";
  if (/^https:\/\/(dialsonic|linekeeper)\.web\.app$/.test(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  }
  if (req.method === "OPTIONS") return void res.writeHead(204).end();
  const idToken = (req.headers.authorization || "").replace(/^Bearer /, "");
  const uid = await getAuth().verifyIdToken(idToken).then((t) => t.uid).catch(() => null);
  if (!uid) return json(res, 401, { error: "Unauthorized" });
  const base = db.collection("users").doc(uid);
  try {
    if (url.pathname === "/tools") return json(res, 200, skillsFor(await featuresOf(base)));
    if (url.pathname === "/tool" && req.method === "POST") {
      const b = await readBody(req, 100_000);
      return json(res, 200, await runSkill(base, String(b.name), b.args || {}, { deviceId: String(b.deviceId || ""), callNumber: String(b.callNumber || ""), owner: !!b.owner, location: String(b.location || "") }));
    }
    const kb = base.collection("knowledge").doc("settings");
    if (url.pathname === "/kb" && req.method === "GET") {
      const files = await kb.collection("files").orderBy("createdAt").get();
      const compiled = (await base.collection("knowledge").doc("compiled").get()).data();
      return json(res, 200, { prompt: (await kb.get()).data()?.prompt || "", files: files.docs.map((f) => ({ id: f.id, name: f.data().name, chars: f.data().text.length, createdAt: f.data().createdAt })), chars: compiled?.chars || 0, truncated: !!compiled?.truncated });
    }
    if (url.pathname === "/kb/prompt" && req.method === "POST") {
      const b = await readBody(req, 500_000);
      await kb.set({ prompt: String(b.prompt || "").slice(0, 200_000), updatedAt: Date.now() }, { merge: true });
      return json(res, 200, await compileKnowledge(base));
    }
    if (url.pathname === "/kb/files" && req.method === "POST") {
      const b = await readBody(req);
      const text = (await extractText(String(b.name), String(b.mimeType || ""), Buffer.from(String(b.data), "base64"))).slice(0, 200_000);
      const ref = await kb.collection("files").add({ name: String(b.name).slice(0, 200), mimeType: String(b.mimeType || ""), text, createdAt: Date.now() });
      // Keep the original (≤700 KB) so the phone app can preview or open it.
      const raw = String(b.data || "");
      if (raw.length <= 940_000) await kb.collection("blobs").doc(ref.id).set({ data: raw, mimeType: String(b.mimeType || ""), name: String(b.name).slice(0, 200) });
      return json(res, 200, { id: ref.id, fileChars: text.length, ...(await compileKnowledge(base)) });
    }
    const del = url.pathname.match(/^\/kb\/files\/([\w-]+)$/);
    if (del && req.method === "DELETE") {
      await kb.collection("files").doc(del[1]).delete();
      await kb.collection("blobs").doc(del[1]).delete().catch(() => {});
      return json(res, 200, await compileKnowledge(base));
    }
    // The phone reports a finished batch call; returns the batch report once every call is done.
    if (url.pathname === "/batch-done" && req.method === "POST") {
      const b = await readBody(req, 10_000);
      return json(res, 200, await batchReport(base, String(b.batchId || "")));
    }
    // "Ask DialSonic" chat agent for the phone app.
    if (url.pathname === "/agent" && req.method === "GET") return json(res, 200, { messages: await chatHistory(base) });
    if (url.pathname === "/agent" && req.method === "POST") {
      const b = await readBody(req, 50_000);
      if (!String(b.text || "").trim()) return json(res, 400, { error: "Say something" });
      return json(res, 200, await ask(base, String(b.text), { deviceId: b.deviceId ? String(b.deviceId) : undefined, location: b.location ? String(b.location) : undefined }));
    }
    if (url.pathname === "/agent" && req.method === "DELETE") {
      await base.collection("assistant").doc("chat").delete();
      return json(res, 200, { messages: [] });
    }
    // AI-app links for the phone app (the web dashboard writes connectorTokens directly).
    const tokens = db.collection("connectorTokens");
    if (url.pathname === "/connectors" && req.method === "GET") {
      const snap = await tokens.where("uid", "==", uid).get();
      return json(res, 200, snap.docs.map((d) => ({ id: d.id, name: d.data().name, createdAt: d.data().createdAt, lastUsedAt: d.data().lastUsedAt || 0 })).sort((a, b) => b.createdAt - a.createdAt));
    }
    if (url.pathname === "/connectors" && req.method === "POST") {
      const b = await readBody(req, 10_000);
      const secret = randomBytes(32).toString("base64url");
      await tokens.doc(createHash("sha256").update(secret).digest("hex")).set({ uid, name: String(b.name || "Connector").trim().slice(0, 40) || "Connector", createdAt: Date.now() });
      return json(res, 200, { link: `https://${req.headers.host}/mcp/${secret}` });
    }
    const revoke = url.pathname.match(/^\/connectors\/([0-9a-f]{64})$/);
    if (revoke && req.method === "DELETE") {
      const ref = tokens.doc(revoke[1]);
      if ((await ref.get()).data()?.uid !== uid) return json(res, 404, { error: "Not found" });
      await ref.delete();
      return json(res, 200, { ok: true });
    }
    // Spreadsheet → rows for the phone app's campaign import (first sheet, up to 1000 rows).
    if (url.pathname === "/sheet" && req.method === "POST") {
      const b = await readBody(req);
      const wb = XLSX.read(Buffer.from(String(b.data), "base64"), { type: "buffer" });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: false })
        .slice(0, 1000).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), String(v).trim()])));
      return json(res, 200, { rows });
    }
    return json(res, 404, { error: "Not found" });
  } catch (e: any) {
    return json(res, 500, { error: e?.message || "Server error" });
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://local");
  if (url.pathname === "/healthz") return void res.end("ok");
  // Cloud Scheduler, every 15 minutes: spend caps, digests, follow-ups, knowledge recompiles.
  if (url.pathname === "/cron" && req.method === "POST") {
    const secret = process.env.CRON_SECRET || "";
    const given = String(req.headers["x-cron-secret"] || "");
    if (secret.length < 32 || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return void res.writeHead(401).end();
    return json(res, 200, await cronAll(db, compileKnowledge));
  }
  if (/^\/(tools?|kb|connectors|sheet|agent|batch-done)(\/|$)/.test(url.pathname)) return appRoutes(req, res, url);
  const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");
  const pathToken = url.pathname.match(/^\/mcp\/([\w-]+)$/)?.[1] || "";
  const uid =
    url.pathname === "/mcp" || pathToken
      ? (await resolveUid(pathToken)) || (await resolveUid(bearer))
      : null;
  if (!uid) {
    res.writeHead(401).end("Unauthorized");
    return;
  }
  const base = db.collection("users").doc(uid);
  // Stateless: a fresh server per request keeps Cloud Run instances interchangeable.
  const server = new McpServer({ name: "linekeeper", version: "0.2.0" });
  registerTools(server, base, process.env.PLACES_API_KEY);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(Number(process.env.PORT || 8080));
