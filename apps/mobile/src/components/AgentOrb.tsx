import React, { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { AppIcon } from "./AppIcon";
import { colors } from "../ui";
import { useReducedMotion } from "../useReducedMotion";
import { useAwake } from "../idle";

// Home status. Ready: a slow, soft glow (standing by, not on a call). On a call: rings ripple
// outward and the phone icon shows. Paused: dim and still.
const SIZE = 92;
const GREEN = "#4ade80";
const RED = "#f87171";
export function AgentOrb({ state }: { state: "off" | "on" | "call" }) {
  const reduced = useReducedMotion();
  const [rings] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  const [breath] = useState(() => new Animated.Value(0));
  const awake = useAwake();
  useEffect(() => {
    rings.forEach((r) => r.setValue(0));
    if (state === "off" || reduced) return;
    if (state === "on" && !awake) {
      // Idle: ease to full brightness and stop; the loop picks up from there on the next touch.
      const rest = Animated.timing(breath, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
      rest.start();
      return () => rest.stop();
    }
    const period = state === "call" ? 1600 : 5000;
    const loops = (state === "call" ? rings : []).map((r, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay((period / rings.length) * i),
          Animated.timing(r, { toValue: 1, duration: period, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(r, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      ),
    );
    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: period / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loops.forEach((l) => l.start());
    breathe.start();
    return () => {
      loops.forEach((l) => l.stop());
      breathe.stop();
    };
  }, [state, reduced, awake, rings, breath]);
  const on = state !== "off";
  // Standing by: green phone. Paused or offline: red phone. No orb, so nothing looks like a call in progress.
  if (state !== "call")
    return (
      <View style={s.still} accessible={false}>
        <Animated.View style={state === "on" && { opacity: breath.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }) }}>
          <AppIcon name="phone" size={132} tintColor={on ? GREEN : RED} />
        </Animated.View>
      </View>
    );
  return (
    <View style={s.wrap} accessible={false}>
      {state === "call" &&
        rings.map((r, i) => (
          <Animated.View
            key={i}
            style={[
              s.ring,
              {
                opacity: r.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.55, 0] }),
                transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
              },
            ]}
          />
        ))}
      <Animated.View
        style={[s.orb, { transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] }]}
      >
        <AppIcon name="phone" size={38} tintColor={colors.background} />
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  still: { height: 140, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  // A check mark drawn as the bottom-right corner of a rotated box.
  tick: { width: 22, height: 42, borderRightWidth: 7, borderBottomWidth: 7, borderRadius: 2, transform: [{ rotate: "45deg" }], marginTop: -10 },
  wrap: { width: SIZE * 2.3, height: SIZE * 2.3, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  ring: {
    position: "absolute",
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 1.5,
    borderColor: colors.accent,
    backgroundColor: "#f3d6b014",
  },
  orb: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accent,
    backgroundImage: "linear-gradient(135deg, #f6d5a3 0%, #e5b09a 55%, #cfabc8 100%)",
    boxShadow: "0 0 36px 4px #f3d6b055",
  },
});
