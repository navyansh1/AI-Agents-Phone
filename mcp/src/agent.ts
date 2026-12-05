import type { DocumentReference } from "firebase-admin/firestore";
import { makeCommand } from "../../packages/core.js";
import { e164, runSkill, skillDeclarations } from "./skills.js";

// "Ask DialSonic": the owner's text agent in the phone app. Gemini plans and calls tools
// (Maps search, SIM calls through the phone's queue, results, web answers, notes, phone
// commands) in a loop. Chat history lives in users/{uid}/assistant/chat.
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "OBJECT", properties, required });
const str = (description: string) => ({ type: "STRING", description });
const agentTools = [
  ...skillDeclarations.owner.filter((s) => !["remember", "recall"].includes(s.name)),
  { name: "schedule_call", description: "Have the phone call one number later, e.g. a reminder or follow-up. Use queue_calls for calls that should start now.", parameters: obj({ number: str("Phone number"), mission: str("What to say or achieve on the call"), in_minutes: { type: "NUMBER", description: "Minutes from now, 1-10080" } }, ["number", "mission", "in_minutes"]) },
  { name: "recent_calls", description: "List the latest calls (incoming and outgoing) with outcome and summary.", parameters: obj({ limit: { type: "NUMBER", description: "1-20, default 8" } }) },
  { name: "save_note", description: "Remember something for the owner across conversations (preferences, people, plans).", parameters: obj({ note: str("The fact to keep") }, ["note"]) },
  { name: "read_notes", description: "Read everything saved with save_note.", parameters: obj({}) },
  { name: "run_on_phone", description: "Run a shell command on the owner's Android phone (ADB shell user) or in Termux. Only works when the owner turned on Phone control in DialSonic settings. Returns a command id; read the output with command_output.", parameters: obj({ command: str("The command line"), termux: { type: "BOOLEAN", description: "Run in Termux instead of the ADB shell" } }, ["command"]) },
  { name: "command_output", description: "Get the status and output of a command started with run_on_phone.", parameters: obj({ id: str("Command id") }, ["id"]) },
];

const system = `You are DialSonic, the owner's personal agent. You run on their Android phone with its SIM card.
You can: find businesses on Google Maps near the phone, make phone calls through the SIM (queue_calls now, schedule_call later) where a voice AI talks for the owner, read call outcomes and summaries, search the web, keep notes, and run commands on the phone when Phone control is on.
Do things rather than describe them. Plan multi-step jobs yourself:
- "Get me the rate for a Hyundai Creta 2015 front bumper in Chennai and negotiate" → find_businesses (e.g. "Hyundai spare parts" near Chennai, plus a second search like "car bumper shop" if few results), pick the 3-6 most relevant with phone numbers, then queue_calls with a complete mission (quote model/year/part, ask price for original and aftermarket, availability, fitting, delivery, then negotiate politely for the best final price and note it) and goal = the owner's words.
- Tell the owner how many calls started. DialSonic calls the owner back with a written-up report automatically when all calls finish, and the report also appears in this chat. Use call_results if they ask before that.
Context pasted by the owner or another AI app is part of the request: use it.
Never make calls the owner didn't ask for. Confirm before more than 10 calls. Keep replies short and friendly; use ₹ and Indian context; numbers default to +91.`;

type Msg = { role: "user" | "model"; text: string; at: number };

async function generate(contents: unknown[]) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Error("Server Gemini key not configured");
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.AGENT_MODEL || process.env.SKILL_MODEL || "gemini-3.8-flash"}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, tools: [{ functionDeclarations: agentTools }] }),
  });
  const data: any = await r.json();
  if (!r.ok) throw Error(data?.error?.message || `Gemini ${r.status}`);
  return data.candidates?.[0]?.content || { role: "model", parts: [] };
}

async function device(base: DocumentReference, wanted?: string) {
  if (wanted) return wanted;
  const snap = await base.collection("devices").orderBy("lastSeen", "desc").limit(1).get();
  if (snap.empty) throw Error("No phone in this workspace");
  return snap.docs[0].id;
}

async function runTool(base: DocumentReference, name: string, args: any, ctx: { deviceId: string; location: string }) {
  switch (name) {
    case "schedule_call": {
      const to = e164(String(args.number));
      if (!to) return { error: "Invalid phone number" };
      const due = Date.now() + Math.min(Math.max(Number(args.in_minutes) || 5, 1), 10080) * 60_000;
      const ref = await base.collection("commands").add({ ...makeCommand(ctx.deviceId, "call", to, String(args.mission).slice(0, 2900)), notBefore: due, expiresAt: due + 15 * 60_000, addToAllowlist: true, source: "assistant" });
      return { scheduled: true, id: ref.id, at: new Date(due).toISOString() };
    }
    case "recent_calls": {
      const snap = await base.collection("calls").orderBy("createdAt", "desc").limit(Math.min(Math.max(Number(args.limit) || 8, 1), 20)).get();
      return { calls: snap.docs.map((d) => { const c = d.data(); return { number: c.to, direction: c.direction, status: c.status, at: new Date(c.createdAt).toISOString(), seconds: c.durationSeconds || 0, summary: c.summary || c.error || "" }; }) };
    }
    case "save_note": {
      const ref = base.collection("assistant").doc("notes");
      const notes = ((await ref.get()).data()?.text || "") as string;
      await ref.set({ text: `${notes}\n- ${String(args.note).slice(0, 500)}`.trim().slice(-20000), updatedAt: Date.now() });
      return { saved: true };
    }
    case "read_notes":
      return { notes: (await base.collection("assistant").doc("notes").get()).data()?.text || "No notes yet." };
    case "run_on_phone": {
      const ref = await base.collection("commands").add({ deviceId: ctx.deviceId, type: args.termux ? "termux" : "shell", command: String(args.command).slice(0, 4000), status: "pending", createdAt: Date.now(), expiresAt: Date.now() + 15 * 60_000, source: "assistant" });
      return { id: ref.id, note: "Queued on the phone; read the result with command_output in a few seconds." };
    }
    case "command_output": {
      const d = (await base.collection("commands").doc(String(args.id)).get()).data();
      return d ? { status: d.status, output: d.output, error: d.error } : { error: "No such command" };
    }
  }
  return runSkill(base, name, args, { deviceId: ctx.deviceId, callNumber: "", owner: true, location: ctx.location, source: "assistant" });
}

export async function chatHistory(base: DocumentReference): Promise<Msg[]> {
  return ((await base.collection("assistant").doc("chat").get()).data()?.messages || []) as Msg[];
}

export async function ask(base: DocumentReference, text: string, opts: { deviceId?: string; location?: string }) {
  const history = await chatHistory(base);
  const messages: Msg[] = [...history, { role: "user", text: text.slice(0, 4000), at: Date.now() }];
  const ctx = { deviceId: await device(base, opts.deviceId), location: opts.location || "" };
  const contents: any[] = messages.slice(-24).map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
  // History keeps a trimmed copy; this turn sees the full request (AI apps may send long context).
  contents[contents.length - 1] = { role: "user", parts: [{ text: text.slice(0, 24000) }] };
  const used: string[] = [];
  let reply = "";
  for (let step = 0; step < 8; step++) {
    const content = await generate(contents);
    contents.push(content); // keep parts as returned (thought signatures) for the next round
    const calls = (content.parts || []).filter((p: any) => p.functionCall);
    if (!calls.length) {
      reply = (content.parts || []).map((p: any) => p.text || "").join("").trim();
      break;
    }
    const responses = [];
    for (const p of calls) {
      const { name, args } = p.functionCall;
      used.push(name);
      const result = await runTool(base, name, args || {}, ctx).catch((e) => ({ error: e?.message || "Tool failed" }));
      responses.push({ functionResponse: { name, response: result as object } });
    }
    contents.push({ role: "user", parts: responses });
  }
  messages.push({ role: "model", text: reply || "Done.", at: Date.now() });
  await base.collection("assistant").doc("chat").set({ messages: messages.slice(-60), updatedAt: Date.now() });
  return { messages: messages.slice(-60), used };
}
