export type CallRecord = {
  id: string;
  deviceId: string;
  to: string;
  direction: "inbound" | "outbound" | "sms";
  status: string;
  createdAt: number;
  durationSeconds?: number;
  summary?: string;
  summaryStatus?: string;
  mission?: string;
  error?: string;
  probe?: boolean;
};
export type Device = {
  id: string;
  name: string;
  /** Owner's own name for the phone; the agent's heartbeat never overwrites it. */
  label?: string;
  lastSeen: number;
  charging: boolean;
  battery: number;
  internet: boolean;
  qualified: boolean;
  status: string;
  activeCallId?: string;
  error?: string;
};
export type Command = {
  deviceId: string;
  type: "call" | "stop" | "hangup" | "settings";
  to?: string;
  mission?: string;
  status: "pending";
  createdAt: number;
  expiresAt: number;
  settings?: Record<string, unknown>;
};
export function normalizePhone(raw: string) {
  const n = raw.trim().replace(/[ ()-]/g, "");
  if (!/^\+[1-9]\d{7,14}$/.test(n))
    throw new Error(
      "Use an international phone number, for example +919876543210",
    );
  return n;
}
export function makeCommand(
  deviceId: string,
  type: Command["type"],
  to?: string,
  mission?: string,
  now = Date.now(),
): Command {
  if (!/^[\w-]{1,64}$/.test(deviceId)) throw new Error("Choose a device first");
  if (type === "call" && (!mission?.trim() || mission.length > 3000))
    throw new Error("Add a task of 1–3000 characters");
  return {
    deviceId,
    type,
    ...(type === "call"
      ? { to: normalizePhone(to || ""), mission: mission!.trim() }
      : {}),
    status: "pending",
    createdAt: now,
    expiresAt: now + 15 * 60_000,
  };
}
export function metrics(records: CallRecord[]) {
  const calls = records.filter(c => c.direction !== "sms");
  return {
    outbound: calls.filter((c) => c.direction === "outbound").length,
    inbound: calls.filter((c) => c.direction === "inbound").length,
    completed: calls.filter((c) => c.status === "completed").length,
    failed: calls.filter((c) =>
      [
        "failed",
        "not_connected",
        "busy",
        "missed",
        "rejected",
        "interrupted",
      ].includes(c.status),
    ).length,
    minutes: Math.round(
      calls.reduce((a, c) => a + (c.durationSeconds || 0), 0) / 60,
    ),
  };
}
export function isOnline(device: Device, now = Date.now()) {
  return device.status === "running" && now - device.lastSeen < 150_000;
}
/** RFC 4180 quoted fields, embedded newlines, BOM, CRLF. Rejects incomplete quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (quoted) throw new Error("CSV has an unclosed quoted field");
  if (cell || row.length) {
    row.push(cell);
    if (row.some(Boolean)) rows.push(row);
  }
  const headers = rows.shift()?.map((h) => h.trim().toLowerCase()) || [];
  if (!headers.includes("phone"))
    throw new Error(
      "CSV needs a phone column. Optional columns: name, mission, consent.",
    );
  if (rows.length > 1000)
    throw new Error("Import up to 1000 contacts at a time");
  return rows.map((r, i) => {
    if (r.length !== headers.length)
      throw new Error(`Row ${i + 2} has the wrong number of columns`);
    const item = Object.fromEntries(headers.map((h, j) => [h, r[j].trim()]));
    item.phone = normalizePhone(item.phone);
    return item;
  });
}
export function csvExport(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const quote = (v: unknown) => {
    let text = String(v ?? "");
    if (/^[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  return [
    keys.map(quote).join(","),
    ...rows.map((r) => keys.map((k) => quote(r[k])).join(",")),
  ].join("\r\n");
}
