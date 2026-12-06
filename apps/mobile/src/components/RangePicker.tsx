import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Chip } from "../motion";
import { Button, colors, radius, ui } from "../ui";
import { BottomSheet } from "./BottomSheet";

// Today · 7 days · 30 days · Custom. Custom opens a month calendar: tap a start day and an end day,
// or pick All time. Ranges are [from, to) in local time.
export type Range = { key: "today" | "7" | "30" | "custom"; from: number; to: number; label: string };

const DAY = 86_400_000;
const midnight = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const short = (t: number) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function preset(key: "today" | "7" | "30", now = Date.now()): Range {
  const end = midnight(now) + DAY;
  const days = key === "today" ? 1 : Number(key);
  return { key, from: end - days * DAY, to: end, label: key === "today" ? "Today" : `${key} days` };
}
const ALL: Range = { key: "custom", from: 0, to: Number.MAX_SAFE_INTEGER, label: "All time" };

export function RangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
        {(["today", "7", "30"] as const).map((k) => (
          <Chip key={k} label={preset(k).label} on={value.key === k} onPress={() => onChange(preset(k))} />
        ))}
        <Chip label={value.key === "custom" ? value.label : "Custom"} on={value.key === "custom"} onPress={() => setOpen(true)} />
      </View>
      <BottomSheet visible={open} title="Date range" closeLabel="Cancel" onClose={() => setOpen(false)}>
        <Calendar
          onPick={(r) => {
            onChange(r);
            setOpen(false);
          }}
        />
      </BottomSheet>
    </>
  );
}

function Calendar({ onPick }: { onPick: (r: Range) => void }) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  });
  const [start, setStart] = useState<number | null>(null);
  const [end, setEnd] = useState<number | null>(null);
  const first = new Date(month);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(first.getFullYear(), first.getMonth(), i + 1).getTime())];
  const tap = (t: number) => {
    if (start === null || end !== null || t < start) {
      setStart(t);
      setEnd(null);
    } else setEnd(t);
  };
  const shift = (n: number) => setMonth(new Date(first.getFullYear(), first.getMonth() + n, 1).getTime());
  const inRange = (t: number) => start !== null && (t === start || (end !== null && t >= start && t <= end));
  return (
    <View style={{ gap: 14, paddingHorizontal: 20 }}>
      <View style={{ alignItems: "center" }}>
        <Chip label="All time" on={false} onPress={() => onPick(ALL)} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable accessibilityLabel="Previous month" hitSlop={12} onPress={() => shift(-1)}>
          <Text style={[ui.title, { fontSize: 22 }]}>‹</Text>
        </Pressable>
        <Text style={ui.label}>{first.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</Text>
        <Pressable accessibilityLabel="Next month" hitSlop={12} onPress={() => shift(1)}>
          <Text style={[ui.title, { fontSize: 22 }]}>›</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <Text key={`h${i}`} style={[ui.note, { width: `${100 / 7}%`, textAlign: "center" }]}>{d}</Text>
        ))}
        {cells.map((t, i) =>
          t === null ? (
            <View key={`e${i}`} style={{ width: `${100 / 7}%`, height: 42 }} />
          ) : (
            <Pressable key={t} onPress={() => tap(t)} style={{ width: `${100 / 7}%`, height: 42, alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 36, height: 36, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: inRange(t) ? colors.accent : "transparent" }}>
                <Text style={[ui.body, { color: inRange(t) ? colors.background : colors.text }]}>{new Date(t).getDate()}</Text>
              </View>
            </Pressable>
          ),
        )}
      </View>
      <Button
        label={start === null ? "Pick a start day" : `Show ${short(start)}${end ? ` – ${short(end)}` : ""}`}
        primary
        disabled={start === null}
        onPress={() =>
          start !== null &&
          onPick({ key: "custom", from: start, to: (end ?? start) + DAY, label: `${short(start)}${end && end !== start ? `–${short(end)}` : ""}` })
        }
      />
    </View>
  );
}
