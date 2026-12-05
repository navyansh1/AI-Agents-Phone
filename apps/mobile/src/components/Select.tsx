import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Chevron, colors, ui, radius } from "../ui";
import { BottomSheet } from "./BottomSheet";
export type Option = { label: string; value: string; hint?: string };
export default function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const choices = options.some((option) => option.value === value)
    ? options
    : [{ value, label: value }, ...options];
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${choices.find((option) => option.value === value)?.label}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={[
          ui.input,
          {
            // Same text inset as text fields so labels and values line up.
            justifyContent: "center",
            paddingLeft: 11,
            paddingRight: 40,
          },
        ]}
      >
        <Text style={[ui.body, { color: colors.text, alignSelf: "stretch" }]}>
          {choices.find((option) => option.value === value)?.label}
          {!!choices.find((option) => option.value === value)?.hint && (
            <Text style={{ color: colors.muted }}>{` · ${choices.find((option) => option.value === value)?.hint?.split(",")[0]}`}</Text>
          )}
        </Text>
        <View style={{ position: "absolute", right: 16 }}>
          <Chevron expanded={open} />
        </View>
      </Pressable>
      <BottomSheet
        visible={open}
        title={label}
        closeLabel="Cancel"
        onClose={() => setOpen(false)}
      >
        {choices.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: option.value === value }}
            onPress={() => {
              onChange(option.value);
              setOpen(false);
            }}
            style={[
              ui.infoRow,
              {
                minHeight: 48,
                borderRadius: radius.box,
                paddingHorizontal: 28,
                borderBottomWidth: 0,
                backgroundColor:
                  option.value === value ? "#f3d6b024" : "transparent",
                justifyContent: "center",
              },
            ]}
          >
            <View style={{ flex: 1, gap: 2, paddingVertical: option.hint ? 8 : 0 }}>
              <Text style={[ui.body, { color: colors.text }]}>{option.label}</Text>
              {!!option.hint && <Text style={ui.note}>{option.hint}</Text>}
            </View>
            {option.value === value && (
              <Text
                style={{
                  color: colors.accent,
                  position: "absolute",
                  right: 12,
                }}
              >
                ✓
              </Text>
            )}
          </Pressable>
        ))}
      </BottomSheet>
    </View>
  );
}
