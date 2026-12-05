import React, { useEffect, useState } from "react";
import { AppIcon, type IconName } from "./components/AppIcon";
import {
  Animated,
  Easing,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "./useReducedMotion";

export const colors = {
  background: "#241e28",
  surface: "#2c2330e6",
  border: "#786575",
  text: "#faf5f0",
  muted: "#eee6df",
  accent: "#f3d6b0",
  danger: "#efb4a9",
};
export function Button({
  label,
  onPress,
  disabled = false,
  primary = false,
  danger = false,
  icon,
  leading = false,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  icon?: IconName;
  /** Left-aligns icon and label so stacked buttons share one icon column. */
  leading?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        primary && ui.primary,
        danger && ui.dangerButton,
        disabled && { opacity: 0.4 },
        pressed && !disabled && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        leading && { alignItems: "stretch" },
      ]}
    >
      <View style={[ui.buttonRow, leading && ui.leadingRow]}>
        {icon && (
          <AppIcon
            name={icon}
            size={28}
            tintColor={primary ? colors.background : undefined}
          />
        )}
        <Text
          style={[
            ui.buttonText,
            leading && { textAlign: "left" },
            primary && { color: colors.background },
            danger && { color: colors.danger },
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
export function Chevron({ expanded = false }: { expanded?: boolean }) {
  const [turn] = useState(() => new Animated.Value(expanded ? 1 : 0));
  const reduced = useReducedMotion();
  useEffect(() => {
    const animation = Animated.timing(turn, {
      toValue: expanded ? 1 : 0,
      duration: reduced ? 0 : 320,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [expanded, reduced, turn]);
  return (
    <Animated.View
      accessible={false}
      style={{
        width: 7,
        height: 7,
        borderRightWidth: 1.5,
        borderBottomWidth: 1.5,
        borderColor: colors.text,
        transform: [
          {
            rotate: turn.interpolate({
              inputRange: [0, 1],
              outputRange: ["45deg", "225deg"],
            }),
          },
        ],
        margin: 4,
      }}
    />
  );
}
export function Disclosure({
  label,
  expanded,
  onPress,
  icon,
}: {
  label: string;
  expanded: boolean;
  onPress: () => void;
  /** With an icon, the row left-aligns to match leading buttons. */
  icon?: IconName;
}) {
  const reduced = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={() => {
        // Lets the sections below glide to their new positions.
        if (!reduced)
          LayoutAnimation.configureNext(
            LayoutAnimation.create(320, "easeInEaseOut", "opacity"),
          );
        onPress();
      }}
      style={({ pressed }) => [
        ui.button,
        { borderRadius: 14, paddingHorizontal: 11, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      {icon ? (
        <View style={[ui.buttonRow, ui.leadingRow]}>
          <AppIcon name={icon} size={28} />
          <Text style={[ui.buttonText, { textAlign: "left" }]}>{label}</Text>
        </View>
      ) : (
        <Text
          style={[ui.buttonText, { alignSelf: "stretch", textAlign: "left" }]}
        >
          {label}
        </Text>
      )}
      <View style={{ position: "absolute", right: 16 }}>
        <Chevron expanded={expanded} />
      </View>
    </Pressable>
  );
}
export function Reveal({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: reduced ? 0 : 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduced]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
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
  page: {
    padding: 24,
    paddingBottom: 32,
    gap: 20,
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
  },
  centered: { flexGrow: 1, justifyContent: "center", paddingBottom: 64 },
  title: {
    color: colors.text,
    fontSize: 20,
    fontFamily: "Allo-SemiBold",
    lineHeight: 27,
  },
  heading: {
    color: colors.text,
    fontSize: 17,
    fontFamily: "Allo-SemiBold",
    textAlign: "center",
  },
  body: {
    color: colors.muted,
    fontSize: 14,
    fontFamily: "Allo",
    lineHeight: 21,
  },
  note: {
    color: colors.muted,
    fontSize: 12,
    fontFamily: "Allo",
    lineHeight: 18,
  },
  section: { gap: 12 },
  surface: {
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 8,
    gap: 12,
  },
  accessRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  label: {
    color: colors.text,
    fontSize: 14,
    fontFamily: "Allo",
    lineHeight: 18,
  },
  input: {
    color: colors.text,
    fontSize: 14,
    fontFamily: "Allo",
    backgroundColor: "#201e24e6",
    borderColor: "#bdaab9",
    borderWidth: 0.75,
    borderRadius: 14,
    padding: 11,
    minHeight: 48,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderWidth: 0.75,
    borderColor: "#bdaab9",
    backgroundColor: "#332734",
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: {
    backgroundColor: colors.accent,
    borderColor: "#f3d6b0",
    backgroundImage:
      "linear-gradient(115deg, #f6d5a3 0%, #e5b09a 55%, #cfabc8 100%)",
  },
  dangerButton: { borderColor: "#68463e" },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  leadingRow: { alignSelf: "stretch", justifyContent: "flex-start", gap: 12 },
  buttonText: {
    color: colors.text,
    fontSize: 14,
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
    textAlign: "center",
  },
});
