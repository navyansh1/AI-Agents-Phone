import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { View } from "react-native";
import Select from "./Select";
import { useToast } from "./Toast";
import { Agent } from "../agent";
import { add, query, type Device } from "../workspace";
import { isOnline, makeCommand } from "../../../../packages/core";

// Voice, models, call limits and hours: kept out of onboarding, changed here. Saved on the phone
// through a settings command so it also works when edited from another device.
const modelRates: Record<string, string> = {
  "gemini-3.5-flash-lite": "₹14.10 input · ₹117.50 output / 1M text tokens · cheapest",
  "gemini-3.8-flash": "₹70.50 input · ₹352.50 output / 1M text tokens through Dec 31",
  "gemini-2.5-flash": "₹28.20 input · ₹235 output / 1M text tokens",
};
const choices = (values: string[]) => values.map((value) => ({ label: value, value, hint: (modelRates[value] ?? (value.includes("live") || value.includes("native-audio") ? "₹282 input · ₹1,128 output / 1M audio tokens" : "Current rate unavailable")) + " · ₹94/USD" }));
export const callModels = choices(["gemini-4-live"]);
// Plain names in the picker; prices live on the Spend tab.
export const summaryModels = [
  { value: "gemini-3.5-flash-lite", label: "Flash-Lite", hint: "Cheapest" },
  { value: "gemini-3.8-flash", label: "Flash 3.8", hint: "Best summaries" },
  { value: "gemini-2.5-flash", label: "Flash 2.5", hint: "Older, low cost" },
];
const hour = (h: number) => `${h % 12 || 12}:00 ${h % 24 < 12 ? "AM" : "PM"}`;
// Gemini voices have no fixed accent: each speaks the call's language natively
// (Indian English, Hindi, Tamil…). The word after the gender is Google's own style tag.
const VOICES = [
  { value: "Zephyr", label: "Zephyr", hint: "Female, bright · clear and friendly" },
  { value: "Kore", label: "Kore", hint: "Female, firm · confident, businesslike" },
  { value: "Aoede", label: "Aoede", hint: "Female, breezy · relaxed and warm" },
  { value: "Leda", label: "Leda", hint: "Female, youthful · light and lively" },
  { value: "Sulafat", label: "Sulafat", hint: "Female, warm · gentle, reassuring" },
  { value: "Puck", label: "Puck", hint: "Male, upbeat · cheerful and quick" },
  { value: "Charon", label: "Charon", hint: "Male, informative · calm, deep" },
  { value: "Fenrir", label: "Fenrir", hint: "Male, excitable · energetic" },
  { value: "Orus", label: "Orus", hint: "Male, firm · steady and serious" },
  { value: "Achird", label: "Achird", hint: "Male, friendly · easygoing" },
];
type Values = { voice: string; liveModel: string; summaryModel: string; dailyLimit: string; startHour: string; endHour: string };

export function AdvancedSettings() {
  const toast = useToast();
  const [v, setV] = useState<Values>({ voice: "Zephyr", liveModel: "gemini-4-live", summaryModel: "gemini-3.8-flash", dailyLimit: "10", startHour: "9", endHour: "20" });
  useFocusEffect(
    useCallback(() => {
      void Agent.settings()
        .then((json: string) => {
          const c = JSON.parse(json);
          setV((o) => ({ ...o, ...Object.fromEntries(Object.keys(o).filter((k) => c[k] !== undefined).map((k) => [k, String(c[k])])) }));
        })
        .catch(() => {});
    }, []),
  );
  const change = async (key: keyof Values, value: string) => {
    const next = { ...v, [key]: value };
    if (Number(next.startHour) >= Number(next.endHour)) return toast("End time must be after start time");
    setV(next);
    try {
      const phone = (await query<Device>("devices", null, false, 20)).find(isOnline);
      if (!phone) throw new Error("The phone agent is offline");
      const numeric = ["dailyLimit", "startHour", "endHour"].includes(key);
      await add("commands", { ...makeCommand(phone.id, "settings"), settings: { [key]: numeric ? Number(value) : value } });
      toast("Saved");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <Select label="Voice" value={v.voice} options={VOICES} onChange={(x) => void change("voice", x)} />
      <Select label="Summary AI" value={v.summaryModel} options={summaryModels} onChange={(x) => void change("summaryModel", x)} />
      <Select label="Calls per day" value={v.dailyLimit} options={[5, 10, 25, 50, 100].map((n) => ({ value: String(n), label: `${n} calls` }))} onChange={(x) => void change("dailyLimit", x)} />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Select label="Call from" value={v.startHour} options={Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: hour(h) }))} onChange={(x) => void change("startHour", x)} />
        </View>
        <View style={{ flex: 1 }}>
          <Select label="Call until" value={v.endHour} options={Array.from({ length: 24 }, (_, h) => ({ value: String(h + 1), label: hour(h + 1) }))} onChange={(x) => void change("endHour", x)} />
        </View>
      </View>
    </View>
  );
}
