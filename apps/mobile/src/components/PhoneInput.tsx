import React, { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { colors, ui, radius } from "../ui";
import { BottomSheet } from "./BottomSheet";

// Country code defaults to India; the owner types only the local number.
const codes = [
  ["+91", "India", "🇮🇳"],
  ["+1", "USA / Canada", "🇺🇸"],
  ["+44", "United Kingdom", "🇬🇧"],
  ["+971", "UAE", "🇦🇪"],
  ["+966", "Saudi Arabia", "🇸🇦"],
  ["+974", "Qatar", "🇶🇦"],
  ["+965", "Kuwait", "🇰🇼"],
  ["+968", "Oman", "🇴🇲"],
  ["+973", "Bahrain", "🇧🇭"],
  ["+65", "Singapore", "🇸🇬"],
  ["+60", "Malaysia", "🇲🇾"],
  ["+977", "Nepal", "🇳🇵"],
  ["+94", "Sri Lanka", "🇱🇰"],
  ["+880", "Bangladesh", "🇧🇩"],
  ["+61", "Australia", "🇦🇺"],
  ["+64", "New Zealand", "🇳🇿"],
  ["+49", "Germany", "🇩🇪"],
  ["+33", "France", "🇫🇷"],
  ["+81", "Japan", "🇯🇵"],
  ["+27", "South Africa", "🇿🇦"],
] as const;
const flag = (code: string) => codes.find(([c]) => c === code)?.[2] || "🌐";

/** Normalises "9884116525", "09884116525", "919884116525" or "+1…" to E.164 (+91 default). */
export function toE164(raw: string, code = "+91") {
  const d = raw.replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(d)) return d;
  const digits = d.replace(/^0+/, "");
  if (code === "+91" && /^91\d{10}$/.test(digits)) return "+" + digits;
  return /^\d{6,14}$/.test(digits) ? code + digits : null;
}
/** Comma/space separated numbers → E.164 list; throws on the first invalid entry. */
export function normaliseList(text: string) {
  return text
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((n) => {
      const e = toE164(n);
      if (!e)
        throw new Error(
          `“${n}” isn't a phone number. Use 10 digits, e.g. 9884116525.`,
        );
      return e;
    })
    .join(",");
}

export function PhoneInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (e164: string) => void;
}) {
  // Longest code first so +971 is never read as +9….
  const match = [...codes].sort((a, b) => b[0].length - a[0].length).find(([c]) => value.startsWith(c));
  const [code, setCode] = useState<string>(match?.[0] || "+91");
  const [open, setOpen] = useState(false);
  const local = match ? value.slice(match[0].length) : value.replace(/^\+/, "");
  const update = (c: string, digits: string) => {
    const clean = digits.replace(/\D/g, "").replace(/^0+/, "");
    onChange(clean ? c + clean : "");
  };
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Country code ${code}`}
          onPress={() => setOpen(true)}
          style={[
            ui.input,
            { justifyContent: "center", paddingHorizontal: 14, minWidth: 96 },
          ]}
        >
          <Text style={[ui.body, { color: colors.text }]}>{flag(code)} {code} ▾</Text>
        </Pressable>
        <TextInput
          accessibilityLabel={label}
          value={local}
          onChangeText={(t) => update(code, t)}
          keyboardType="phone-pad"
          placeholder="98841 16525"
          placeholderTextColor="#a8949f"
          style={[ui.input, { flex: 1 }]}
          maxLength={14}
        />
      </View>
      <BottomSheet
        visible={open}
        title="Country code"
        closeLabel="Cancel"
        onClose={() => setOpen(false)}
      >
        {codes.map(([c, name, icon]) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ checked: c === code }}
            onPress={() => {
              setCode(c);
              update(c, local);
              setOpen(false);
            }}
            style={{
              minHeight: 48,
              borderRadius: radius.box,
              paddingHorizontal: 28,
              justifyContent: "center",
              backgroundColor: c === code ? "#f3d6b024" : "transparent",
            }}
          >
            <Text style={[ui.body, { color: colors.text, fontSize: 15 }]}>
              {icon}  {name}  <Text style={{ color: colors.accent }}>{c}</Text>
            </Text>
          </Pressable>
        ))}
      </BottomSheet>
    </View>
  );
}
