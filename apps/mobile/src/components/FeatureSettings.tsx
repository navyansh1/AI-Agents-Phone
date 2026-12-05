import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Pressable, Switch, Text, View } from "react-native";
import { Agent } from "../agent";
import { colors, ui } from "../ui";
import { useToast } from "./Toast";

// Call features, stored in users/{uid}/settings/features. The server applies them to every call
// (via the knowledge base and skill list) and enforces the spend cap and follow-ups.
export type Features = {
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
export const featureDefaults: Features = {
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

const stamp = () => Date.now();

export function FeatureSettings() {
  const toast = useToast();
  const [f, setF] = useState<Features>(featureDefaults);
  useFocusEffect(
    useCallback(() => {
      void Agent.workspaceGet("settings/features")
        .then((json: string) => setF({ ...featureDefaults, ...(JSON.parse(json) || {}) }))
        .catch(() => {});
    }, []),
  );
  const set = async (patch: Partial<Features>) => {
    const next = { ...f, ...patch };
    setF(next);
    try {
      await Agent.workspaceUpdate("settings/features", JSON.stringify({ ...patch, updatedAt: stamp() }));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const toggle = (label: string, note: string, key: keyof Features) => (
    <View style={ui.accessRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.label}>{label}</Text>
        <Text style={ui.note}>{note}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={Boolean(f[key])}
        onValueChange={(v) => void set({ [key]: v } as Partial<Features>)}
        trackColor={{ true: "#b9879f", false: "#4a3b48" }}
        thumbColor={f[key] ? colors.accent : "#d9cdd0"}
      />
    </View>
  );
  const choice = <T extends string | number>(label: string, value: T, options: [T, string][], onPick: (v: T) => void) => (
    <View style={[ui.accessRow, { flexDirection: "column", alignItems: "stretch" }]}>
      <Text style={ui.label}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map(([v, text]) => (
          <Pressable
            key={String(v)}
            accessibilityRole="radio"
            accessibilityState={{ checked: v === value }}
            onPress={() => onPick(v)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 18,
              borderWidth: 0.75,
              borderColor: v === value ? colors.accent : "#bdaab9",
              backgroundColor: v === value ? colors.accent : "#332734",
            }}
          >
            <Text style={{ fontFamily: "Allo-SemiBold", fontSize: 13, color: v === value ? colors.background : colors.text }}>{text}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
  return (
    <View style={ui.section}>
      <Text style={ui.heading}>Call features</Text>
      {toggle("Fill pauses", "Says “one moment” while it looks things up", "filler")}
      {toggle("Transfer on request", "“Human” or “owner” connects the caller to you", "humanOnRequest")}
      {toggle("Remember callers", "Keeps notes about callers for next time", "rememberCallers")}
      {toggle("Take bookings", `Books ${f.slotMinutes}-minute slots, ${f.bookingStart}:00–${f.bookingEnd}:00`, "bookings")}
      {f.bookings &&
        choice("Booking hours", `${f.bookingStart}-${f.bookingEnd}`, [["9-17", "9–5"], ["10-18", "10–6"], ["10-20", "10–8"], ["8-22", "8–10"]], (v) => {
          const [a, b] = v.split("-").map(Number);
          void set({ bookingStart: a, bookingEnd: b });
        })}
      {f.bookings && choice("Slot length", f.slotMinutes, [[15, "15 min"], [30, "30 min"], [60, "1 hour"]], (v) => void set({ slotMinutes: v }))}
      {choice("Daily AI spend cap", f.spendCap, [[0, "Off"], [50, "₹50"], [100, "₹100"], [250, "₹250"], [500, "₹500"]], (v) => void set({ spendCap: v }))}
      {choice("Missed callers", f.followUp, [["off", "Off"], ["digest", "Evening digest"], ["call", "Digest + call back"]], (v) => void set({ followUp: v }))}
    </View>
  );
}
