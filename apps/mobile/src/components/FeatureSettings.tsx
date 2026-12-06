import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Keyboard, Pressable, Switch, Text, TextInput, View } from "react-native";
import { Agent } from "../agent";
import { Button, colors, ui, radius } from "../ui";
import { useToast } from "./Toast";
import { add, query, type Device } from "../workspace";
import { isOnline, makeCommand } from "../../../../packages/core";

// Call features, stored in users/{uid}/settings/features. The server applies them to every call
// (via the knowledge base and skill list) and enforces the spend cap and follow-ups.
const ampm = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}`;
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
  skipSilence: boolean;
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
  skipSilence: true,
};

const stamp = () => Date.now();
const presets = [0, 50, 100, 250, 500];

export function FeatureSettings() {
  const toast = useToast();
  const [customCap, setCustomCap] = useState(false);
  const [capText, setCapText] = useState("");
  // Auto-answer lives in the phone agent's own settings, not the shared features document.
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [f, setF] = useState<Features>(featureDefaults);
  const saveCap = () => {
    const n = Math.round(Number(capText));
    if (!n) return toast("Enter an amount in rupees");
    // Preset amounts have their own chip; picking them keeps the chips in sync.
    if (presets.includes(n)) return toast(`₹${n} is already an option. Pick it above.`);
    Keyboard.dismiss();
    setCapText("");
    setCustomCap(false);
    void set({ spendCap: n });
    toast(`Daily cap set to ₹${n}`);
  };
  useFocusEffect(
    useCallback(() => {
      void Agent.settings()
        .then((json: string) => setAnswer(JSON.parse(json).autoAnswer !== false))
        .catch(() => {});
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
  // The phone applies voice detection itself, so send the switch to it as a settings command.
  const setSkipSilence = async (on: boolean) => {
    await set({ skipSilence: on });
    try {
      const phone = (await query<Device>("devices", null, false, 20)).find(isOnline);
      if (phone) await add("commands", { ...makeCommand(phone.id, "settings"), settings: { vad: on } });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const setAutoAnswer = async (on: boolean) => {
    setAnswer(on);
    try {
      const phone = (await query<Device>("devices", null, false, 20)).find(isOnline);
      if (!phone) throw new Error("Start the agent first");
      await add("commands", { ...makeCommand(phone.id, "settings"), settings: { autoAnswer: on } });
      toast(on ? "DialSonic answers your calls" : "Calls ring for you to answer");
    } catch (e) {
      setAnswer(!on);
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const toggle = (label: string, note: string, key: keyof Features, onChange?: (v: boolean) => void) => (
    <View style={ui.accessRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.label}>{label}</Text>
        <Text style={ui.note}>{note}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={Boolean(f[key])}
        onValueChange={(v) => (onChange ? onChange(v) : void set({ [key]: v } as Partial<Features>))}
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
              borderRadius: radius.pill,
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
      {answer !== null && (
        <View style={ui.accessRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={ui.label}>Answer calls automatically</Text>
            <Text style={ui.note}>Off: calls ring and you pick up yourself</Text>
          </View>
          <Switch
            accessibilityLabel="Answer calls automatically"
            value={answer}
            onValueChange={(v) => void setAutoAnswer(v)}
            trackColor={{ true: "#b9879f", false: "#4a3b48" }}
            thumbColor={answer ? colors.accent : "#d9cdd0"}
          />
        </View>
      )}
      {toggle("Fill pauses", "Says “one moment” while it looks things up", "filler")}
      {toggle("Transfer on request", "“Human” or “owner” connects the caller to you", "humanOnRequest")}
      {toggle("Skip silence", "Sends only speech to Gemini, so quiet moments cost nothing", "skipSilence", (v) => void setSkipSilence(v))}
      {toggle("Remember callers", "Keeps notes about callers for next time", "rememberCallers")}
      {toggle("Take bookings", `Books ${f.slotMinutes}-minute slots, ${ampm(f.bookingStart)}–${ampm(f.bookingEnd)}`, "bookings")}
      {f.bookings &&
        choice("Booking hours", `${f.bookingStart}-${f.bookingEnd}`, [["9-17", "9–5"], ["10-18", "10–6"], ["10-20", "10–8"], ["8-22", "8–10"]], (v) => {
          const [a, b] = v.split("-").map(Number);
          void set({ bookingStart: a, bookingEnd: b });
        })}
      {f.bookings && choice("Slot length", f.slotMinutes, [[15, "15 min"], [30, "30 min"], [60, "1 hour"]], (v) => void set({ slotMinutes: v }))}
      {choice("Daily AI spend cap", presets.includes(f.spendCap) && !customCap ? f.spendCap : -1, [[0, "Off"], [50, "₹50"], [100, "₹100"], [250, "₹250"], [500, "₹500"], [-1, presets.includes(f.spendCap) ? "Custom" : `₹${f.spendCap}`]], (v) => {
        if (v === -1) return setCustomCap(true);
        setCustomCap(false);
        void set({ spendCap: v });
      })}
      {customCap && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={ui.label}>₹</Text>
          <TextInput
            style={[ui.input, { flex: 1 }]}
            keyboardType="number-pad"
            value={capText}
            autoFocus
            onChangeText={(t) => setCapText(t.replace(/[^\d]/g, ""))}
            placeholder="Daily limit in rupees"
            placeholderTextColor="#a8949f"
            accessibilityLabel="Custom daily AI spend cap in rupees"
            returnKeyType="done"
            onSubmitEditing={() => saveCap()}
          />
          <View style={{ width: 96 }}>
            <Button label="Set" primary disabled={!capText} onPress={() => saveCap()} />
          </View>
        </View>
      )}
      {choice("Missed callers", f.followUp, [["off", "Off"], ["digest", "Digest"], ["call", "Call back"]], (v) => void set({ followUp: v }))}
    </View>
  );
}
