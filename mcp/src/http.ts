import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { compileKnowledge, extractText, runSkill, skillDeclarations } from "./skills.js";
import { registerTools } from "./tools.js";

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
  const ref = db.collection("connectorTokens").doc(createHash("sha256").update(secret).digest("hex"));
  const data = (await ref.get()).data();
  if (!data?.uid) return null;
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
    if (url.pathname === "/tools") return json(res, 200, skillDeclarations);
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
      return json(res, 200, { id: ref.id, fileChars: text.length, ...(await compileKnowledge(base)) });
    }
    const del = url.pathname.match(/^\/kb\/files\/([\w-]+)$/);
    if (del && req.method === "DELETE") {
      await kb.collection("files").doc(del[1]).delete();
      return json(res, 200, await compileKnowledge(base));
    }
    return json(res, 404, { error: "Not found" });
  } catch (e: any) {
    return json(res, 500, { error: e?.message || "Server error" });
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://local");
  if (url.pathname === "/healthz") return void res.end("ok");
  if (/^\/(tools?|kb)(\/|$)/.test(url.pathname)) return appRoutes(req, res, url);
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
