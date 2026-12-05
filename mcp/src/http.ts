import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { registerTools } from "./tools.js";

// Remote MCP endpoint for Claude (claude.ai connector or `claude mcp add --transport http`).
// Single owner: a long random token in the Authorization header or the URL path guards it.
const uid = process.env.PHONE_AGENT_UID,
  token = process.env.MCP_TOKEN || "";
if (!uid || token.length < 32)
  throw new Error("Set PHONE_AGENT_UID and a 32+ character MCP_TOKEN.");
initializeApp({
  credential: applicationDefault(),
  projectId: process.env.FIREBASE_PROJECT_ID || "linekeeper-navy-20261205",
});
const base = getFirestore().collection("users").doc(uid);

const same = (a: string) =>
  a.length === token.length && timingSafeEqual(Buffer.from(a), Buffer.from(token));

createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://local");
  if (url.pathname === "/healthz") return void res.end("ok");
  const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");
  const pathToken = url.pathname.match(/^\/mcp\/([\w-]+)$/)?.[1] || "";
  if (!(url.pathname === "/mcp" || pathToken) || !(same(bearer) || same(pathToken))) {
    res.writeHead(401).end("Unauthorized");
    return;
  }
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
