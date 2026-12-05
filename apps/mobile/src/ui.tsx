import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export const colors = {
  background: "#101c18",
  surface: "#192b23",
  border: "#354a3e",
  text: "#f0f4ec",
  muted: "#b0c2b5",
  accent: "#d5e8bd",
  danger: "#efb4a9",
};
export function Button({
  label,
  onPress,
  disabled = false,
  primary = false,
  danger = false,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        primary && ui.primary,
        danger && ui.dangerButton,
        (disabled || pressed) && { opacity: disabled ? 0.4 : 0.75 },
      ]}
    >
      <Text
        style={[
          ui.buttonText,
          primary && { color: colors.background },
          danger && { color: colors.danger },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={ui.infoRow}>
      <Text style={ui.body}>{label}</Text>
      <Text selectable style={ui.value}>
        {value}
      </Text>
    </View>
  );
}
export const ui = StyleSheet.create({
  page: { padding: 22, paddingBottom: 48, gap: 24 },
  title: {
    color: colors.text,
    fontSize: 28,
    fontFamily: "Allo-SemiBold",
    lineHeight: 35,
  },
  heading: { color: colors.text, fontSize: 19, fontFamily: "Allo-SemiBold" },
  body: {
    color: colors.muted,
    fontSize: 15,
    fontFamily: "Allo",
    lineHeight: 23,
  },
  note: {
    color: colors.muted,
    fontSize: 13,
    fontFamily: "Allo",
    lineHeight: 20,
  },
  section: { gap: 14 },
  surface: {
    backgroundColor: colors.surface,
    padding: 18,
    borderRadius: 8,
    gap: 14,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  label: {
    color: colors.text,
    fontSize: 14,
    fontFamily: "Allo",
    lineHeight: 20,
  },
  input: {
    color: colors.text,
    fontSize: 16,
    fontFamily: "Allo",
    backgroundColor: "#132219",
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 6,
    padding: 13,
    minHeight: 48,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  dangerButton: { borderColor: "#68463e" },
  buttonText: {
    color: colors.text,
    fontSize: 15,
    fontFamily: "Allo-SemiBold",
    textAlign: "center",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  value: {
    color: colors.text,
    fontSize: 14,
    fontFamily: "Allo",
    flexShrink: 1,
    textAlign: "right",
  },
  message: {
    color: colors.accent,
    fontFamily: "Allo",
    fontSize: 14,
    lineHeight: 21,
  },
});
