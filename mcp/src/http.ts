import { createServer } from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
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

createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://local");
  if (url.pathname === "/healthz") return void res.end("ok");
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
