// Typed access to users/{uid}/… through the native Workspace functions (in the APK since build 6),
// so dashboard screens ship by OTA without new native code.
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Agent } from "./agent";
import type { CallRecord, Device } from "../../../packages/core";

export type { CallRecord, Device };
export type Call = CallRecord & {
  ownerCall?: boolean;
  usage?: string;
  /** Call audio heard vs streamed to Gemini (on-phone voice detection). */
  audioMs?: number;
  audioSentMs?: number;
  connectedAt?: number;
  endedAt?: number;
  handoff?: string;
  handoffReason?: string;
  handledAt?: number;
};
export type Task = {
  id: string;
  type: string;
  to?: string;
  mission?: string;
  status: string;
  createdAt: number;
  notBefore?: number;
  error?: string;
  source?: string;
};
export type Turn = { role: string; text: string; at: number; sequence: number };

export async function query<T>(
  path: string,
  orderBy: string | null,
  descending: boolean,
  limit: number,
): Promise<T[]> {
  return JSON.parse(
    await Agent.workspaceQuery(path, orderBy, descending, limit, null, null),
  );
}
export async function get<T>(path: string): Promise<T | null> {
  return JSON.parse(await Agent.workspaceGet(path));
}
export async function add(path: string, data: object): Promise<string> {
  return Agent.workspaceAdd(path, JSON.stringify(data));
}

/** Loads while the screen is focused and refreshes every `everyMs`; `reload` forces a refresh. */
export function useLive<T>(load: () => Promise<T>, initial: T, everyMs = 10_000) {
  const [data, setData] = useState<T>(initial);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const loader = useRef(load);
  useEffect(() => {
    loader.current = load;
  });
  const reload = useCallback(async () => {
    try {
      setData(await loader.current());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      reload();
      const timer = setInterval(reload, everyMs);
      return () => clearInterval(timer);
    }, [reload, everyMs]),
  );
  return { data, error, loading, reload };
}

export const unconnected = [
  "failed",
  "not_connected",
  "busy",
  "missed",
  "rejected",
  "interrupted",
];
export function duration(seconds = 0) {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  return m ? `${m}m ${String(seconds % 60).padStart(2, "0")}s` : `${seconds}s`;
}
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
export function when(t: number) {
  const d = new Date(t);
  const clock = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "am" : "pm"}`;
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return clock;
  return `${d.getDate()} ${months[d.getMonth()]}, ${clock}`;
}
/** Model summaries come back as Markdown; show them as plain text. */
export const plain = (text = "") =>
  text.replace(/\*\*|__|`|^#+\s*/gm, "").replace(/^\s*[-*]\s+/gm, "").replace(/^(Reason|Summary):\s*/i, "").trim();
/** +919884116525 → +91 98841 16525 (other countries unchanged). */
// Indian numbers read as 10 digits in two groups ("95662 16689"), never with +91.
export const pretty = (n = "") => (/^\+91\d{10}$/.test(n) ? `${n.slice(3, 8)} ${n.slice(8)}` : n);
/** First summary line for lists, without a "Reason:" label. */
export const headline = (summary = "") => plain((summary.split("\n").find((l) => l.trim()) || "").replace(/^\W*reason\W*:\s*/i, ""));
export function day(t: number) {
  const d = new Date(t);
  return `${d.getDate()} ${months[d.getMonth()]}`;
}
