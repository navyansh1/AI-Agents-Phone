import React, { useEffect, useState } from "react";
import { AppIcon, type IconName } from "./components/AppIcon";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "./useReducedMotion";
import RAnimated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Shine } from "./components/Shine";

/** Corner radii: every box, card, field and menu uses `box`; buttons, pills and badges use `pill`. */
export const radius = { box: 16, pill: 999 };
export const colors = {
  background: "#241e28",
  surface: "#2c2330e6",
  border: "#786575",
  /** Hairline between rows: a soft peach that sits on the Peach glow background. */
  rule: "#f3d6b03d",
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
  soft = false,
  icon,
  leading = false,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  /** Translucent peach: a gentle main action on a card. */
  soft?: boolean;
  icon?: IconName;
  /** Left-aligns icon and label so stacked buttons share one icon column. */
  leading?: boolean;
}) {
  // Spring press on the UI thread; main and destructive actions also tap the haptic motor.
  const scale = useSharedValue(1);
  const press = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <RAnimated.View style={press}>
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => scale.set(withSpring(0.96, { damping: 18, stiffness: 420 }))}
      onPressOut={() => scale.set(withSpring(1, { damping: 14, stiffness: 300 }))}
      onPress={() => {
        if (primary || danger) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        ui.button,
        primary && ui.primary,
        soft && ui.soft,
        danger && ui.dangerButton,
        disabled && { opacity: 0.4 },
        pressed && !disabled && { opacity: 0.9 },
        leading && { alignItems: "stretch" },
      ]}
    >
      {primary && <Shine disabled={disabled} />}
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
    </RAnimated.View>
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        { borderRadius: radius.box, paddingHorizontal: 11, opacity: pressed ? 0.8 : 1 },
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
/**
 * Opens and closes by animating its real height, so the content above and below glides
 * with it (the home page is vertically centred). Children stay mounted while closing.
 */
export function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const [height, setHeight] = useState(0);
  const [mounted, setMounted] = useState(open);
  const [progress] = useState(() => new Animated.Value(open ? 1 : 0));
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reduced ? 0 : open ? 420 : 320,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    });
    animation.start(({ finished }) => finished && !open && setMounted(false));
    return () => animation.stop();
  }, [open, progress, reduced]);
  if (!mounted) return null;
  return (
    <Animated.View
      style={{
        overflow: "hidden",
        height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
      }}
    >
      <Animated.View
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          opacity: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.6, 1] }),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
        }}
      >
        {children}
      </Animated.View>
    </Animated.View>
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
    fontSize: 26,
    fontFamily: "Display",
    lineHeight: 34,
    letterSpacing: 0.6,
  },
  display: {
    color: colors.text,
    fontSize: 48,
    fontFamily: "Display",
    lineHeight: 60,
    letterSpacing: 1,
    textAlign: "center",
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
    borderRadius: radius.box,
    gap: 12,
  },
  accessRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.rule,
  },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.rule },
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
    borderRadius: radius.box,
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
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: {
    overflow: "hidden",
    backgroundColor: colors.accent,
    borderColor: "#f3d6b0",
    backgroundImage:
      "linear-gradient(115deg, #f6d5a3 0%, #e5b09a 55%, #cfabc8 100%)",
  },
  soft: { backgroundColor: "#f6d5a324", borderColor: "#f6d5a366" },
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
    borderBottomColor: colors.rule,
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
