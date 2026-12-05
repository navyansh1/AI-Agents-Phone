import React, { useMemo, useState } from "react";
import { callCost, rupees, rupeesPerMinute } from "../../../packages/pricing";

// Spend and usage: estimated Gemini cost (₹) per call, per day and per kind of call.
type Call = {
  id: string;
  to: string;
  direction: string;
  status: string;
  createdAt: number;
  durationSeconds?: number;
  ownerCall?: boolean;
  probe?: boolean;
  usage?: string;
  batchId?: string;
};
const day = (t: number) =>
  new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function FinOps({ calls }: { calls: Call[] }) {
  const [range, setRange] = useState(7);
  const since = Date.now() - range * 86_400_000;
  const scoped = calls.filter((c) => c.direction !== "sms" && c.createdAt >= since);
  const stats = useMemo(() => {
    const seconds = scoped.reduce((s, c) => s + (c.durationSeconds || 0), 0);
    const cost = scoped.reduce(
      (s, c) => s + callCost(c.durationSeconds || 0),
      0,
    );
    const byDay = new Map<
      string,
      { cost: number; mins: number; calls: number }
    >();
    for (const c of scoped) {
      const k = day(c.createdAt),
        v = byDay.get(k) || { cost: 0, mins: 0, calls: 0 };
      v.cost += callCost(c.durationSeconds || 0);
      v.mins += (c.durationSeconds || 0) / 60;
      v.calls++;
      byDay.set(k, v);
    }
    const kind = (c: Call) =>
      c.probe
        ? "Audio tests"
        : c.ownerCall
          ? "Your assistant calls"
          : c.direction === "inbound"
            ? "Incoming (receptionist)"
            : "Outgoing (tasks & campaigns)";
    const byKind = new Map<string, number>();
    for (const c of scoped)
      byKind.set(
        kind(c),
        (byKind.get(kind(c)) || 0) + callCost(c.durationSeconds || 0),
      );
    const tokens = scoped.reduce((s, c) => {
      try {
        return s + (JSON.parse(c.usage || "{}").totalTokenCount || 0);
      } catch {
        return s;
      }
    }, 0);
    return {
      seconds,
      cost,
      byDay: [...byDay.entries()].reverse(),
      byKind: [...byKind.entries()].sort((a, b) => b[1] - a[1]),
      tokens,
      connected: scoped.filter((c) => (c.durationSeconds || 0) > 0),
    };
  }, [scoped]);
  const max = Math.max(...stats.byDay.map(([, v]) => v.cost), 0.01);
  return (
    <section className="panel finops">
      <div className="section-heading">
        <div>
          <h2>Spend</h2>
          <p>
            Gemini voice cost estimated at {rupees(rupeesPerMinute)} per call
            minute; your SIM plan covers airtime.
          </p>
        </div>
        <select
          value={range}
          onChange={(e) => setRange(Number(e.target.value))}
          aria-label="Range"
        >
          {[1, 7, 30, 90].map((d) => (
            <option key={d} value={d}>
              {d === 1 ? "Today" : `Last ${d} days`}
            </option>
          ))}
        </select>
      </div>
      <div className="metrics">
        {[
          ["Spend", rupees(stats.cost)],
          ["Call minutes", (stats.seconds / 60).toFixed(1)],
          ["Connected calls", String(stats.connected.length)],
          [
            "Avg per call",
            rupees(
              stats.connected.length ? stats.cost / stats.connected.length : 0,
            ),
          ],
          ...(stats.tokens
            ? [["Gemini tokens", stats.tokens.toLocaleString("en-IN")]]
            : []),
        ].map(([label, value]) => (
          <div className="metric" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="finops-grid">
        <div>
          <h3>By day</h3>
          {stats.byDay.length ? (
            stats.byDay.map(([d, v]) => (
              <div className="bar-row" key={d}>
                <span>{d}</span>
                <div className="bar">
                  <i style={{ width: `${(v.cost / max) * 100}%` }} />
                </div>
                <b>{rupees(v.cost)}</b>
                <small>
                  {v.calls} calls · {v.mins.toFixed(1)} min
                </small>
              </div>
            ))
          ) : (
            <p className="muted">No calls in this range.</p>
          )}
        </div>
        <div>
          <h3>By kind of call</h3>
          {stats.byKind.map(([k, v]) => (
            <div className="bar-row" key={k}>
              <span>{k}</span>
              <b>{rupees(v)}</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
