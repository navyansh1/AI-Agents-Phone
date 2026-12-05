import React, { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "./firebase";

const relay = "https://linekeeper-mcp-504093129095.asia-south1.run.app/mcp/";

const toHex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

type Connector = {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt?: number;
};

/** Per-app MCP links. Only the SHA-256 of each secret is stored; the link is shown once. */
export function Connectors({
  uid,
  notify,
}: {
  uid: string;
  notify: (text: string) => void;
}) {
  const [items, setItems] = useState<Connector[]>([]),
    [name, setName] = useState("Claude"),
    [link, setLink] = useState("");
  useEffect(() => {
    if (!db) return;
    return onSnapshot(
      query(collection(db, "connectorTokens"), where("uid", "==", uid)),
      (snap) =>
        setItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Connector, "id">) }))
            .sort((a, b) => b.createdAt - a.createdAt),
        ),
      (e) => notify(e.message),
    );
  }, [uid]);
  const create = async () => {
    if (!db) return;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const secret = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const hash = toHex(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)),
    );
    await setDoc(doc(db, "connectorTokens", hash), {
      uid,
      name: name.trim().slice(0, 40) || "Connector",
      createdAt: Date.now(),
    });
    setLink(relay + secret);
  };
  return (
    <section className="panel settings connectors">
      <h3>Connect AI apps</h3>
      <p className="muted">
        Paste a link into Claude, ChatGPT or any MCP client as a custom
        connector. It can place calls from your phone, so treat it like a
        password.
      </p>
      <div className="connector-new">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Connector name"
          placeholder="Claude"
        />
        <button
          className="primary"
          onClick={() => void create().catch((e) => notify(e.message))}
        >
          Create link
        </button>
      </div>
      {link && (
        <div className="connector-link">
          <code>{link}</code>
          <button
            onClick={() =>
              void navigator.clipboard
                .writeText(link)
                .then(() => notify("Link copied. It won’t be shown again."))
            }
          >
            Copy
          </button>
        </div>
      )}
      {items.map((item) => (
        <div className="connector-row" key={item.id}>
          <div>
            <b>{item.name}</b>
            <span className="muted">
              Created {new Date(item.createdAt).toLocaleDateString()}
              {item.lastUsedAt
                ? ` · used ${new Date(item.lastUsedAt).toLocaleString()}`
                : " · not used yet"}
            </span>
          </div>
          <button
            onClick={() =>
              db &&
              void deleteDoc(doc(db, "connectorTokens", item.id))
                .then(() => notify(`${item.name} link revoked.`))
                .catch((e) => notify(e.message))
            }
          >
            Revoke
          </button>
        </div>
      ))}
    </section>
  );
}
