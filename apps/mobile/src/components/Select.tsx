import React, { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, colors, ui } from "../ui";
export type Option = { label: string; value: string };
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
    <View style={{ gap: 8 }}>
      <Text style={ui.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${choices.find((option) => option.value === value)?.label}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={[
          ui.input,
          { flexDirection: "row", justifyContent: "space-between", gap: 10 },
        ]}
      >
        <Text style={[ui.body, { color: colors.text, flex: 1 }]}>
          {choices.find((option) => option.value === value)?.label}
        </Text>
        <Text style={{ color: colors.muted }}>⌄</Text>
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        transparent
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "#0008",
          }}
        >
          <Pressable
            style={{ flex: 1 }}
            accessibilityLabel="Close options"
            onPress={() => setOpen(false)}
          />
          <SafeAreaView
            edges={["bottom"]}
            style={{
              maxHeight: "75%",
              backgroundColor: colors.surface,
              padding: 22,
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              gap: 14,
            }}
          >
            <Text accessibilityRole="header" style={ui.heading}>
              {label}
            </Text>
            <ScrollView>
              {choices.map((option) => (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: option.value === value }}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  style={[ui.infoRow, { minHeight: 52 }]}
                >
                  <Text style={[ui.body, { color: colors.text, flex: 1 }]}>
                    {option.label}
                  </Text>
                  {option.value === value && (
                    <Text style={{ color: colors.accent }}>✓</Text>
                  )}
                </Pressable>
              ))}
            </ScrollView>
            <Button label="Cancel" onPress={() => setOpen(false)} />
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}
