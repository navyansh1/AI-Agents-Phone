import React, { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { colors } from "../ui";
import { useReducedMotion } from "../useReducedMotion";

export const STEPS = 4;
// The frame stays still. Only this small capsule moves between fixed dots.
export function SetupProgress({ step }: { step: number }) {
  const [position] = useState(() => new Animated.Value(step * 22));
  const reduced = useReducedMotion();
  useEffect(() => {
    const animation = Animated.timing(position, {
      toValue: step * 22,
      duration: reduced ? 0 : 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [step, position, reduced]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Phone setup"
      accessibilityValue={{
        min: 1,
        max: STEPS,
        now: step + 1,
        text: `Step ${step + 1} of ${STEPS}`,
      }}
      style={{
        width: 84,
        height: 6,
        flexDirection: "row",
        alignItems: "center",
      }}
    >
      {[0, 1, 2, 3].map((index) => (
        <View
          key={index}
          style={{
            position: "absolute",
            left: index * 22 + 6,
            height: 6,
            width: 6,
            borderRadius: 3,
            backgroundColor: index < step ? "#ae8796" : colors.border,
          }}
        />
      ))}
      <Animated.View
        style={{
          position: "absolute",
          height: 6,
          width: 18,
          borderRadius: 3,
          backgroundColor: colors.accent,
          transform: [{ translateX: position }],
        }}
      />
    </View>
  );
}
