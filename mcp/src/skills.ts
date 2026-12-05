import type { DocumentReference } from "firebase-admin/firestore";
import * as XLSX from "xlsx";
import { makeCommand } from "../../packages/core.js";

// Skills the phone's AI can use during a live call. Declared here (Gemini function format)
// and fetched by the APK, so new skills ship from the server without an app update.
type Ctx = { deviceId: string; callNumber: string; owner: boolean; location: string };
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "OBJECT", properties, required });
const str = (description: string) => ({ type: "STRING", description });

const callerSkills = [
  { name: "remember", description: "Save a useful fact about this caller for future calls (name, preference, request).", parameters: obj({ note: str("The fact to remember") }, ["note"]) },
  { name: "recall", description: "Read what was saved about this caller in earlier calls.", parameters: obj({}) },
];
const ownerSkills = [
  ...callerSkills,
  { name: "find_businesses", description: "Search Google Maps for businesses with phone numbers near the owner, e.g. 'car battery shop'.", parameters: obj({ query: str("What to look for"), near: str("Optional area; defaults to the phone's location"), limit: { type: "NUMBER", description: "1-10, default 5" } }, ["query"]) },
  { name: "queue_calls", description: "Queue calls the phone will make after this call ends, one after another. Returns a batch id to fetch results later.", parameters: obj({ numbers: { type: "ARRAY", items: { type: "STRING" }, description: "Phone numbers (10-digit Indian or +country)" }, mission: str("What to ask or achieve on each call") }, ["numbers", "mission"]) },
  { name: "call_results", description: "Get the status and summaries of calls in a batch queued earlier.", parameters: obj({ batch_id: str("Batch id from queue_calls") }, ["batch_id"]) },
  { name: "web_answer", description: "Answer a question with a live Google search (prices, facts, opening hours, news).", parameters: obj({ question: str("The question") }, ["question"]) },
];
export const skillDeclarations = { owner: ownerSkills, caller: callerSkills };

export const e164 = (raw: string) => {
  const d = (raw || "").replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(d)) return d;
  if (/^\d{10}$/.test(d)) return "+91" + d;
  if (/^91\d{10}$/.test(d)) return "+" + d;
  return null;
};

async function gemini(prompt: string, extra: Record<string, unknown> = {}, parts: unknown[] = []) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Error("Server Gemini key not configured");
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.SKILL_MODEL || "gemini-3.8-flash"}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [...parts, { text: prompt }] }], ...extra }),
  });
  const data: any = await r.json();
  if (!r.ok) throw Error(data?.error?.message || `Gemini ${r.status}`);
  return (data.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("").trim();
}

export async function placesSearch(query: string, limit: number, near?: string, location?: string) {
  const key = process.env.PLACES_API_KEY;
  if (!key) throw Error("Places search is not configured");
  const body: any = { textQuery: near ? `${query} near ${near}` : query, pageSize: 20 };
  const [lat, lng] = (location || "").split(",").map(Number);
  if (!near && Number.isFinite(lat) && Number.isFinite(lng)) body.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius: 8000 } };
  const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.rating,places.userRatingCount,places.currentOpeningHours.openNow" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error(`Places search failed (${r.status})`);
  return (((await r.json()).places || []) as any[]).filter((p) => p.internationalPhoneNumber).slice(0, Math.min(Math.max(limit || 5, 1), 10))
    .map((p) => ({ name: p.displayName?.text, phone: e164(p.internationalPhoneNumber), address: p.formattedAddress, rating: p.rating, reviews: p.userRatingCount, openNow: p.currentOpeningHours?.openNow }));
}

export async function runSkill(base: DocumentReference, name: string, args: any, ctx: Ctx): Promise<unknown> {
  const allowed = (ctx.owner ? ownerSkills : callerSkills).some((s) => s.name === name);
  if (!allowed) return { error: `Skill ${name} is not available on this call` };
  const contact = base.collection("contacts").doc((e164(ctx.callNumber) || "unknown").replace("+", ""));
  switch (name) {
    case "remember":
      await contact.set({ notes: (await contact.get()).data()?.notes ? `${(await contact.get()).data()!.notes}\n${String(args.note).slice(0, 500)}` : String(args.note).slice(0, 500), updatedAt: Date.now() }, { merge: true });
      return { saved: true };
    case "recall":
      return { notes: (await contact.get()).data()?.notes || "Nothing saved yet." };
    case "find_businesses":
      return { results: await placesSearch(String(args.query), Number(args.limit) || 5, args.near, ctx.location) };
    case "queue_calls": {
      const numbers = (args.numbers as string[] || []).map(e164).filter(Boolean).slice(0, 10) as string[];
      if (!numbers.length) return { error: "No valid phone numbers" };
      const batchId = `b${Date.now().toString(36)}`;
      for (const to of numbers)
        await base.collection("commands").add({ ...makeCommand(ctx.deviceId, "call", to, String(args.mission).slice(0, 2900)), addToAllowlist: true, batchId, source: "owner-call" });
      return { batch_id: batchId, queued: numbers.length, note: "Calls start after this call ends, about a minute apart." };
    }
    case "call_results": {
      const cmds = await base.collection("commands").where("batchId", "==", String(args.batch_id)).get();
      const out = [];
      for (const c of cmds.docs) {
        const d = c.data(); const call = d.callId ? (await base.collection("calls").doc(d.callId).get()).data() : undefined;
        out.push({ to: d.to, command: d.status, call: call?.status, summary: call?.summary || (call ? "summary pending" : undefined), error: d.error || call?.error });
      }
      return { batch_id: args.batch_id, calls: out };
    }
    case "web_answer":
      return { answer: await gemini(`Answer briefly for a phone conversation (2-4 sentences, include numbers/prices if relevant): ${String(args.question).slice(0, 1000)}`, { tools: [{ google_search: {} }] }) };
  }
  return { error: "Unknown skill" };
}

// ---- Knowledge base: owner prompt + uploaded files → one compiled text the phone injects into calls.
export async function extractText(name: string, mimeType: string, data: Buffer) {
  const lower = name.toLowerCase();
  if (/\.(xlsx|xls|ods)$/.test(lower) || mimeType.includes("spreadsheet") || mimeType.includes("excel")) {
    const wb = XLSX.read(data, { type: "buffer" });
    return wb.SheetNames.map((s) => `### Sheet: ${s}\n${XLSX.utils.sheet_to_csv(wb.Sheets[s])}`).join("\n\n");
  }
  if (/\.(csv|txt|md|json)$/.test(lower) || mimeType.startsWith("text/")) return data.toString("utf8");
  // PDFs, images, Word etc.: let Gemini read the file and return every useful fact as plain text.
  return gemini("Extract all information from this file as plain text for a phone assistant's knowledge base. Keep every price, product, policy, name, number and table row. No commentary.",
    {}, [{ inline_data: { mime_type: mimeType || "application/pdf", data: data.toString("base64") } }]);
}

export async function compileKnowledge(base: DocumentReference) {
  const kb = base.collection("knowledge");
  const prompt = (await kb.doc("settings").get()).data()?.prompt || "";
  const files = await kb.doc("settings").collection("files").orderBy("createdAt").get();
  let text = prompt ? `## Instructions and context\n${prompt}\n` : "";
  for (const f of files.docs) text += `\n## File: ${f.data().name}\n${f.data().text}\n`;
  await kb.doc("compiled").set({ text: text.slice(0, 60000), chars: text.length, truncated: text.length > 60000, updatedAt: Date.now() });
  return { chars: text.length, truncated: text.length > 60000 };
}
