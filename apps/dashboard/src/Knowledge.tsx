import React, { useEffect, useState } from "react";
import { auth } from "./firebase";

// Knowledge base: one big prompt plus files (PDF, Excel, CSV, images…). The DialSonic server
// turns files into text and compiles everything the phone adds to every call.
const relay = "https://linekeeper-mcp-504093129095.asia-south1.run.app";
type Kb = {
  prompt: string;
  files: { id: string; name: string; chars: number }[];
  chars: number;
  truncated: boolean;
};

async function api(path: string, init: RequestInit = {}) {
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw Error("Connect your workspace first");
  const r = await fetch(relay + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(body.error || `Request failed (${r.status})`);
  return body;
}
const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export function Knowledge({ notify }: { notify: (t: string) => void }) {
  const [kb, setKb] = useState<Kb | null>(null),
    [prompt, setPrompt] = useState(""),
    [busy, setBusy] = useState("");
  const load = () =>
    api("/kb")
      .then((k: Kb) => {
        setKb(k);
        setPrompt(k.prompt);
      })
      .catch((e) => notify(e.message));
  useEffect(() => {
    void load();
  }, []);
  const work = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(label);
    try {
      await fn();
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  return (
    <section className="panel settings knowledge">
      <h3>Knowledge base</h3>
      <p className="muted">
        Everything the assistant should know: who you are, products, prices,
        policies, scripts. Added to every call.
      </p>
      <label>
        Context
        <textarea
          className="kb-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Paste a long prompt: business details, offers, FAQs, how to talk, what to collect…"
        />
      </label>
      <button
        className="primary"
        disabled={!!busy}
        onClick={() =>
          void work("save", () =>
            api("/kb/prompt", {
              method: "POST",
              body: JSON.stringify({ prompt }),
            }).then(() => notify("Knowledge saved.")),
          )
        }
      >
        {busy === "save" ? "Saving…" : "Save context"}
      </button>
      <label className="upload">
        {busy === "upload"
          ? "Reading files…"
          : "Add files (PDF, Excel, CSV, images, Word)"}
        <input
          type="file"
          multiple
          accept=".pdf,.xlsx,.xls,.csv,.ods,.txt,.md,.doc,.docx,image/*"
          disabled={!!busy}
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            if (files.length)
              void work("upload", async () => {
                for (const f of files) {
                  if (f.size > 20_000_000)
                    throw Error(`${f.name} is over 20 MB`);
                  await api("/kb/files", {
                    method: "POST",
                    body: JSON.stringify({
                      name: f.name,
                      mimeType: f.type,
                      data: await toBase64(f),
                    }),
                  });
                }
                notify(`${files.length} file(s) added.`);
              });
          }}
        />
      </label>
      {kb?.files.map((f) => (
        <div className="connector-row" key={f.id}>
          <div>
            <b>{f.name}</b>
            <span className="muted">
              {f.chars.toLocaleString("en-IN")} characters extracted
            </span>
          </div>
          <button
            disabled={!!busy}
            onClick={() =>
              void work("delete", () =>
                api(`/kb/files/${f.id}`, { method: "DELETE" }),
              )
            }
          >
            Remove
          </button>
        </div>
      ))}
      {kb && (
        <p className="muted">
          Total {kb.chars.toLocaleString("en-IN")} characters
          {kb.truncated
            ? " — over the 60,000 limit; the end is cut off. Remove or shorten files."
            : "."}
        </p>
      )}
    </section>
  );
}
