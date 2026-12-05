// Authenticated calls to the DialSonic server (Cloud Run) from app screens: knowledge base,
// sheets, AI-app links and the Ask DialSonic agent. Needs the APK's idToken() (build 7+).
import { Agent } from "./agent";

export const relay = "https://linekeeper-mcp-504093129095.asia-south1.run.app";
export const serverReady = typeof Agent.idToken === "function";
export const needsUpdate = "Install the latest DialSonic app to use this.";

export async function api<T = any>(path: string, init: { method?: string; body?: object } = {}): Promise<T> {
  if (!serverReady) throw new Error(needsUpdate);
  const token: string = await Agent.idToken();
  const r = await fetch(relay + path, {
    method: init.method || (init.body ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `Request failed (${r.status})`);
  return body as T;
}
