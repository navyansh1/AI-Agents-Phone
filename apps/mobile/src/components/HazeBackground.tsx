import React, { useEffect, useState } from "react";
import {
  Animated,
  AppState,
  Easing,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useReducedMotion } from "../useReducedMotion";

// Owner's FeralUI Solar flare: #FFF6DE, #FFC24B, #F4664D, #8A2E5E.
// Native gradients and native-driver transforms keep the existing APK compatible.
export function HazeBackground() {
  const { width, height } = useWindowDimensions();
  const [phase] = useState(() => new Animated.Value(0));
  const [active, setActive] = useState(AppState.currentState === "active");
  const reduced = useReducedMotion();
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (reduced || !active) {
      phase.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(phase, {
          toValue: 1,
          duration: 12000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(phase, {
          toValue: 0,
          duration: 12000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, reduced, phase]);
  const size = Math.max(width * 1.7, height * 0.85);
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={[
        StyleSheet.absoluteFill,
        {
          overflow: "hidden",
          backgroundColor: "#281e2a",
          backgroundImage:
            "linear-gradient(155deg, #573b40 0%, #683e32 42%, #33243f 100%)",
        },
      ]}
    >
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          top: -size * 0.35,
          left: -size * 0.32,
          backgroundImage:
            "radial-gradient(circle, #FFC24B80 0%, #F4664D78 38%, transparent 72%)",
          opacity: phase.interpolate({
            inputRange: [0, 1],
            outputRange: [0.62, 0.82],
          }),
          transform: [
            {
              translateX: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [-90, 100],
              }),
            },
            {
              translateY: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [45, -55],
              }),
            },
          ],
        }}
      />
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          bottom: -size * 0.25,
          right: -size * 0.3,
          backgroundImage:
            "radial-gradient(circle, #8A2E5Ecc 0%, #F4664D66 40%, transparent 74%)",
          opacity: 0.72,
          transform: [
            {
              translateX: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [45, -70],
              }),
            },
            {
              translateY: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [-55, 60],
              }),
            },
            {
              scale: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1.18],
              }),
            },
          ],
        }}
      />
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: "#100d1633" }]}
      />
    </View>
  );
}
