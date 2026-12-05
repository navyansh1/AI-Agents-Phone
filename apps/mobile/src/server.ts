// The "server" now runs on the phone: native functions (OnPhone.kt) for the assistant and
// knowledge base, and SheetJS here for spreadsheets. Only the AI-app link still uses the relay.
import * as XLSX from "xlsx";
import { Agent } from "./agent";

export const relay = "https://linekeeper-mcp-504093129095.asia-south1.run.app";
export const serverReady = typeof Agent.assistantAsk === "function";
export const needsUpdate = "Install the latest DialSonic app to use this.";

/** Calls an on-phone function that returns JSON. */
export async function phone<T = any>(fn: string, ...args: unknown[]): Promise<T> {
  if (!serverReady) throw new Error(needsUpdate);
  return JSON.parse(await Agent[fn](...args)) as T;
}

/** First sheet of an Excel/CSV file as rows keyed by header (up to 1000). */
export function sheetRows(base64: string): Record<string, string>[] {
  const wb = XLSX.read(base64, { type: "base64" });
  return XLSX.utils
    .sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: false })
    .slice(0, 1000)
    .map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), String(v).trim()])));
}

/** Every sheet as CSV text, for the knowledge base. */
export function sheetText(base64: string) {
  const wb = XLSX.read(base64, { type: "base64" });
  return wb.SheetNames.map((s) => `### Sheet: ${s}\n${XLSX.utils.sheet_to_csv(wb.Sheets[s])}`).join("\n\n");
}
export const isSheet = (name: string, mime = "") =>
  /\.(xlsx|xls|ods|csv)$/i.test(name) || /spreadsheet|excel|csv/.test(mime);
