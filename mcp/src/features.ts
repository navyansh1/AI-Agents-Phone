import type { DocumentReference, Firestore } from "firebase-admin/firestore";
import { makeCommand } from "../../packages/core.js";
import { callCost, rupees } from "../../packages/pricing.js";

// Owner feature switches (users/{uid}/settings/features), set in the phone app's Settings.
// Call behaviour reaches calls through the compiled knowledge base; the 15-minute cron
// enforces the spend cap, writes the evening digest and follows up missed calls.
export type Features = {
  filler: boolean;
  humanOnRequest: boolean;
  rememberCallers: boolean;
  bookings: boolean;
  bookingStart: number;
  bookingEnd: number;
  slotMinutes: number;
  spendCap: number; // ₹ per day, 0 = off
  followUp: "off" | "digest" | "call";
  updatedAt?: number;
  pausedOn?: string;
};
export const defaults: Features = {
  filler: true,
  humanOnRequest: true,
  rememberCallers: true,
  bookings: false,
  bookingStart: 10,
  bookingEnd: 18,
  slotMinutes: 30,
  spendCap: 0,
  followUp: "digest",
};
export async function featuresOf(base: DocumentReference): Promise<Features> {
  return { ...defaults, ...((await base.collection("settings").doc("features").get()).data() || {}) } as Features;
}

/** Plain-language rules appended to the knowledge base so every call follows the owner's switches. */
export function behaviourRules(f: Features) {
  const rules = [];
  if (f.filler) rules.push("Before using a tool or looking something up, say a short natural filler first (\"one moment, let me check\") so the caller never hears silence.");
  if (f.humanOnRequest) rules.push("If the caller says \"human\", \"person\", \"agent\" or asks for the owner, stop and call transfer_to_human at once. If that fails, take a message.");
  if (f.bookings) rules.push(`You can book appointments between ${f.bookingStart}:00 and ${f.bookingEnd}:00 in ${f.slotMinutes}-minute slots: check_availability first, confirm name, number, date, time and reason with the caller, then book_appointment.`);
  if (!f.rememberCallers) rules.push("Do not save notes about callers.");
  return rules.length ? `## How to handle calls\n${rules.map((r) => `- ${r}`).join("\n")}\n` : "";
}

const ist = (t = Date.now()) => new Date(t + 5.5 * 3600_000); // read with getUTC* for IST wall time
const dayKey = (t = Date.now()) => ist(t).toISOString().slice(0, 10);
const startOfDay = () => { const d = ist(); return Date.now() - ((d.getUTCHours() * 60 + d.getUTCMinutes()) * 60 + d.getUTCSeconds()) * 1000; };

async function addToChat(base: DocumentReference, text: string) {
  const chat = base.collection("assistant").doc("chat");
  const messages = ((await chat.get()).data()?.messages || []) as unknown[];
  await chat.set({ messages: [...messages, { role: "model", text, at: Date.now() }].slice(-60), updatedAt: Date.now() });
}

/** One pass for one workspace; safe to run every 15 minutes. */
export async function cronFor(base: DocumentReference, recompile: (b: DocumentReference) => Promise<unknown>) {
  const f = await featuresOf(base);
  const today = dayKey();
  const out: string[] = [];
  const calls = (await base.collection("calls").where("createdAt", ">=", startOfDay()).get()).docs.map((d) => ({ id: d.id, ...(d.data() as any) }));

  // Switch changes reach calls through the compiled knowledge base.
  const compiled = (await base.collection("knowledge").doc("compiled").get()).data();
  const kbEdited = (await base.collection("knowledge").doc("settings").get()).data()?.updatedAt || 0;
  if (Math.max(f.updatedAt || 0, kbEdited) > (compiled?.updatedAt || 0)) { await recompile(base); out.push("recompiled"); }

  // Spend cap: stop the agent once today's estimated AI cost passes the cap (once per day).
  const spent = calls.reduce((s, c) => s + callCost(c.durationSeconds || 0), 0);
  if (f.spendCap > 0 && spent >= f.spendCap && f.pausedOn !== today) {
    const devices = await base.collection("devices").where("status", "==", "running").get();
    for (const d of devices.docs) await base.collection("commands").add({ ...makeCommand(d.id, "stop"), source: "spend-cap" });
    await base.collection("settings").doc("features").set({ pausedOn: today }, { merge: true });
    await addToChat(base, `Paused: today's AI spend reached ${rupees(spent)} (cap ${rupees(f.spendCap)}). Start the agent on the phone to resume.`);
    out.push("paused");
  }

  // Missed or cut-short incoming calls from people other than the owner's own test calls.
  const missed = calls.filter((c) => c.direction === "inbound" && !c.ownerCall && c.to && c.to !== "Unknown" &&
    (["missed", "rejected", "not_connected"].includes(c.status) || (c.status === "completed" && (c.durationSeconds || 0) < 15)));
  if (f.followUp === "call") {
    const device = (await base.collection("devices").orderBy("lastSeen", "desc").limit(1).get()).docs[0]?.id;
    for (const c of missed) {
      if (c.followedUp || !device) continue;
      const already = calls.some((o) => o.direction === "outbound" && o.to === c.to && o.createdAt > c.createdAt);
      if (!already)
        await base.collection("commands").add({ ...makeCommand(device, "call", c.to, "Call back this person: they called earlier but the call was missed or cut short. Apologise briefly, introduce yourself as the owner's assistant and ask how you can help. Follow the knowledge base."), addToAllowlist: true, source: "follow-up" });
      await base.collection("calls").doc(c.id).set({ followedUp: Date.now() }, { merge: true });
      out.push(`follow-up ${c.to}`);
    }
  }

  // Evening digest at 21:00 IST, once a day.
  if (f.followUp !== "off" && ist().getUTCHours() >= 21) {
    const ref = base.collection("reports").doc(`digest-${today}`);
    if (!(await ref.get()).exists) {
      const answered = calls.filter((c) => (c.durationSeconds || 0) > 0).length;
      const lines = [
        `Today: ${calls.length} calls (${calls.filter((c) => c.direction === "inbound").length} incoming, ${calls.filter((c) => c.direction === "outbound").length} outgoing), ${answered} connected, about ${rupees(spent)} of AI.`,
        missed.length ? `Missed or cut short (${missed.length}): ${[...new Set(missed.map((c) => c.to))].join(", ")}${f.followUp === "call" ? " (called back automatically)" : ""}.` : "No missed callers.",
        ...calls.filter((c) => c.summary && c.direction === "inbound").slice(0, 6).map((c) => `• ${c.to}: ${String(c.summary).split("\n")[0].slice(0, 160)}`),
      ];
      await ref.set({ text: lines.join("\n"), kind: "digest", createdAt: Date.now() });
      await addToChat(base, `Daily digest\n\n${lines.join("\n")}`);
      out.push("digest");
    }
  }
  return out;
}

export async function cronAll(db: Firestore, recompile: (b: DocumentReference) => Promise<unknown>) {
  const result: Record<string, string[]> = {};
  for (const user of await db.collection("users").listDocuments())
    result[user.id] = await cronFor(user, recompile).catch((e) => [`error: ${e?.message}`]);
  return result;
}
