import React, { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "./firebase";

// Call features shared with the phone app (users/{uid}/settings/features). The DialSonic server
// applies them to every call and enforces the spend cap and missed-caller follow-ups.
type Features = {
  filler: boolean;
  humanOnRequest: boolean;
  rememberCallers: boolean;
  bookings: boolean;
  bookingStart: number;
  bookingEnd: number;
  slotMinutes: number;
  spendCap: number;
  followUp: "off" | "digest" | "call";
};
const defaults: Features = {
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

export function FeatureSettings({ uid, notify }: { uid: string; notify: (t: string) => void }) {
  const [f, setF] = useState<Features>(defaults);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, `users/${uid}/settings/features`), (s) => setF({ ...defaults, ...(s.data() || {}) }), (e) => notify(e.message));
  }, [uid]);
  const set = (patch: Partial<Features>) => {
    setF({ ...f, ...patch });
    if (db)
      void setDoc(doc(db, `users/${uid}/settings/features`), { ...patch, updatedAt: Date.now() }, { merge: true }).catch((e) => notify(e.message));
  };
  const box = (key: keyof Features, label: string) => (
    <label className="checkbox">
      <input type="checkbox" checked={Boolean(f[key])} onChange={(e) => set({ [key]: e.target.checked } as Partial<Features>)} />
      {label}
    </label>
  );
  const hours = Array.from({ length: 24 }, (_, h) => h);
  return (
    <section className="panel settings">
      <h3>Call features</h3>
      <p className="muted">Same switches as the phone app. Changes reach calls within 15 minutes.</p>
      {box("filler", "Fill pauses (“one moment”) while it looks things up")}
      {box("humanOnRequest", "Transfer to you when a caller asks for a person")}
      {box("rememberCallers", "Remember callers between calls")}
      {box("bookings", "Take bookings on calls")}
      {f.bookings && (
        <div className="form-grid">
          <label>
            From
            <select value={f.bookingStart} onChange={(e) => set({ bookingStart: Number(e.target.value) })}>
              {hours.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
            </select>
          </label>
          <label>
            Until
            <select value={f.bookingEnd} onChange={(e) => set({ bookingEnd: Number(e.target.value) })}>
              {hours.map((h) => <option key={h} value={h + 1}>{String(h + 1).padStart(2, "0")}:00</option>)}
            </select>
          </label>
          <label>
            Slot
            <select value={f.slotMinutes} onChange={(e) => set({ slotMinutes: Number(e.target.value) })}>
              {[15, 30, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
        </div>
      )}
      <div className="form-grid">
        <label>
          Daily AI spend cap
          <select value={f.spendCap} onChange={(e) => set({ spendCap: Number(e.target.value) })}>
            {[0, 50, 100, 250, 500].map((v) => <option key={v} value={v}>{v ? `₹${v}` : "Off"}</option>)}
          </select>
        </label>
        <label>
          Missed callers
          <select value={f.followUp} onChange={(e) => set({ followUp: e.target.value as Features["followUp"] })}>
            <option value="off">Off</option>
            <option value="digest">Evening digest</option>
            <option value="call">Digest + call back</option>
          </select>
        </label>
      </div>
    </section>
  );
}
