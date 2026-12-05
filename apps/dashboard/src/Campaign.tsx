import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { addDoc, collection } from "firebase/firestore";
import { db } from "./firebase";

// Excel/CSV → calling campaign. Finds the phone column, turns every other column into that
// person's context, fills {Column} placeholders in the task, and spaces the calls out.
const phoneHeader = /phone|mobile|number|contact|whatsapp|cell/i;
export const toE164 = (raw: unknown) => {
  const d = String(raw ?? "").replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(d)) return d;
  if (/^\d{10}$/.test(d)) return "+91" + d;
  if (/^0\d{10}$/.test(d)) return "+91" + d.slice(1);
  if (/^91\d{10}$/.test(d)) return "+" + d;
  return null;
};

export function Campaign({
  uid,
  deviceId,
  notify,
}: {
  uid: string;
  deviceId: string;
  notify: (t: string) => void;
}) {
  const [rows, setRows] = useState<Record<string, string>[]>([]),
    [phoneCol, setPhoneCol] = useState(""),
    [task, setTask] = useState(
      "Introduce yourself, ask {Name} if they are interested in {Product}, and note their answer.",
    ),
    [useColumns, setUseColumns] = useState(true),
    [spacing, setSpacing] = useState(2),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false);
  const headers = rows[0] ? Object.keys(rows[0]) : [];
  const people = useMemo(
    () =>
      rows
        .map((r) => ({ row: r, phone: toE164(r[phoneCol]) }))
        .filter((p) => p.phone),
    [rows, phoneCol],
  );
  const missionFor = (r: Record<string, string>) => {
    const filled = task.replace(
      /\{([^}]+)\}/g,
      (_, k) =>
        r[k] ??
        r[
          Object.keys(r).find((h) => h.toLowerCase() === k.toLowerCase()) || ""
        ] ??
        "",
    );
    const context = Object.entries(r)
      .filter(([k, v]) => k !== phoneCol && String(v).trim())
      .map(([k, v]) => `${k}: ${v}`)
      .join("; ");
    return (
      useColumns && context
        ? `${filled}\nAbout this person: ${context}`
        : filled
    ).slice(0, 2900);
  };
  const load = async (file: File) => {
    const wb = XLSX.read(await file.arrayBuffer());
    const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[wb.SheetNames[0]],
      { defval: "", raw: false },
    );
    if (!data.length) throw Error("The sheet is empty");
    const cleaned = data
      .slice(0, 1000)
      .map((r) =>
        Object.fromEntries(
          Object.entries(r).map(([k, v]) => [k.trim(), String(v).trim()]),
        ),
      );
    const keys = Object.keys(cleaned[0]);
    const guess =
      keys.find((k) => phoneHeader.test(k)) ||
      keys.find(
        (k) => cleaned.filter((r) => toE164(r[k])).length > cleaned.length / 2,
      ) ||
      keys[0];
    setRows(cleaned);
    setPhoneCol(guess);
    notify(
      `${cleaned.length} rows loaded from ${file.name}. Phone column: ${guess}.`,
    );
  };
  const queueAll = async () => {
    if (!db) return;
    setBusy(true);
    try {
      const batchId = `c${Date.now().toString(36)}`,
        start = Date.now();
      for (const [i, p] of people.entries()) {
        const notBefore = start + i * spacing * 60_000;
        await addDoc(collection(db, `users/${uid}/commands`), {
          deviceId,
          type: "call",
          to: p.phone,
          mission: missionFor(p.row),
          status: "pending",
          createdAt: Date.now(),
          notBefore,
          expiresAt: notBefore + 15 * 60_000,
          batchId,
          source: "campaign",
          addToAllowlist: true,
        });
      }
      notify(
        `${people.length} calls scheduled, ${spacing} min apart (batch ${batchId}).`,
      );
      setRows([]);
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel settings campaign">
      <h3>Calling campaign</h3>
      <p className="muted">
        Upload Excel or CSV. Every column besides the phone number becomes
        context for that person; use {"{Column}"} in the task to insert values.
        10-digit numbers get +91 automatically.
      </p>
      <label className="upload">
        Upload sheet
        <input
          type="file"
          accept=".xlsx,.xls,.csv,.ods"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f).catch((err) => notify(err.message));
          }}
        />
      </label>
      {rows.length > 0 && (
        <>
          <label>
            Phone column
            <select
              value={phoneCol}
              onChange={(e) => setPhoneCol(e.target.value)}
            >
              {headers.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
          <label>
            Task for each call
            <textarea value={task} onChange={(e) => setTask(e.target.value)} />
          </label>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={useColumns}
              onChange={(e) => setUseColumns(e.target.checked)}
            />
            Give the AI every other column as context
          </label>
          <label>
            Minutes between calls
            <select
              value={spacing}
              onChange={(e) => setSpacing(Number(e.target.value))}
            >
              {[1, 2, 3, 5, 10, 15].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <p className="muted">
            {people.length} of {rows.length} rows have a valid number. Preview
            of the first call:
          </p>
          {people[0] && (
            <pre className="mission-preview">{missionFor(people[0].row)}</pre>
          )}
          <label className="checkbox">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I'm allowed to call these numbers (consent / not on DND).
          </label>
          <button
            className="primary"
            disabled={!consent || busy || !people.length}
            onClick={() => void queueAll()}
          >
            {busy ? "Scheduling…" : `Schedule ${people.length} calls`}
          </button>
        </>
      )}
    </section>
  );
}
