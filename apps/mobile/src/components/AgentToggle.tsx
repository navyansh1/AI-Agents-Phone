import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useAwake } from "../idle";
import { useDriftClock } from "../motion";
import { useReducedMotion } from "../useReducedMotion";
import { colors } from "../ui";
import { Shine } from "./Shine";

// Home's main control. Running: dark pill, green breathing ring around a pause icon.
// Paused: peach gradient pill with a play icon. Springs on press with a firm haptic.
const GREEN = "#4ade80";

export function AgentToggle({ running, disabled, onPress }: { running: boolean; disabled?: boolean; onPress: () => void }) {
  const scale = useSharedValue(1);
  // Breathing ring while running; glides to rest when the app is idle.
  const awake = useAwake();
  const reduced = useReducedMotion();
  const clock = useDriftClock(running && awake && !reduced);
  const press = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const ring = useAnimatedStyle(() => {
    const glow = 0.5 - Math.cos((Math.PI * clock.get()) / 1600) / 2;
    return { opacity: 0.35 + glow * 0.5, transform: [{ scale: 1 + glow * 0.12 }] };
  });
  return (
    <Animated.View style={[press, disabled && { opacity: 0.45 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={running ? "Pause agent" : "Start agent"}
        disabled={disabled}
        onPressIn={() => scale.set(withSpring(0.95, { damping: 16, stiffness: 420 }))}
        onPressOut={() => scale.set(withSpring(1, { damping: 12, stiffness: 280 }))}
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          onPress();
        }}
        style={[s.pill, running ? s.running : s.paused]}
      >
        {!running && <Shine disabled={disabled} />}
        <View style={s.iconWrap}>
          {running && <Animated.View style={[s.ring, ring]} />}
          <View style={[s.icon, { backgroundColor: running ? "#1c2b22" : colors.background }]}>
            {running ? (
              <View style={{ flexDirection: "row", gap: 5 }}>
                <View style={[s.bar, { backgroundColor: GREEN }]} />
                <View style={[s.bar, { backgroundColor: GREEN }]} />
              </View>
            ) : (
              <View style={s.play} />
            )}
          </View>
        </View>
        <Text style={[s.label, { color: running ? colors.text : colors.background }]}>{running ? "Pause agent" : "Start agent"}</Text>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10, paddingLeft: 10, paddingRight: 24, borderRadius: 999, alignSelf: "center", minWidth: 240 },
  running: { backgroundColor: "#2a2230", borderWidth: 1, borderColor: "#4ade8055", boxShadow: "0 0 24px 0 #4ade8033" },
  paused: { overflow: "hidden", backgroundColor: colors.accent, backgroundImage: "linear-gradient(115deg, #f6d5a3 0%, #e5b09a 55%, #cfabc8 100%)", boxShadow: "0 8px 24px 0 #f3d6b044" },
  iconWrap: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: GREEN },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  bar: { width: 5, height: 16, borderRadius: 2 },
  play: { marginLeft: 4, width: 0, height: 0, borderTopWidth: 9, borderBottomWidth: 9, borderLeftWidth: 15, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: colors.accent },
  label: { fontFamily: "Allo-Bold", fontSize: 17, letterSpacing: 0.2 },
});
