import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { registerTools } from "./tools.js";
const projectId = process.env.FIREBASE_PROJECT_ID || "linekeeper-navy-20261205";
const uid = process.env.PHONE_AGENT_UID;
if (!uid)
  throw new Error(
    "Set PHONE_AGENT_UID to your Firebase Authentication user UID.",
  );
initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore(),
  base = db.collection("users").doc(uid);
const server = new McpServer({ name: "linekeeper", version: "0.2.0" });
registerTools(server, base, process.env.PLACES_API_KEY);
await server.connect(new StdioServerTransport());
