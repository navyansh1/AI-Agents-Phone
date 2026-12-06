import React, { useState } from "react";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { useAwake } from "../idle";
import { useDriftClock } from "../motion";
import { useReducedMotion } from "../useReducedMotion";

// Slow liquid inside a gradient button: three soft colour pools drift on long, offset loops,
// so the surface is always gently moving and never repeats in an obvious way.
// The parent needs overflow "hidden" and a border radius. Glides to rest when the app is idle, the button is
// disabled (it's hidden then) or the phone asks for reduced motion, so it costs nothing per frame.
const POOLS = [
  { color: "#f9dcae", ms: 9000, x: [-0.25, 0.55], y: [-0.6, 0.2] },
  { color: "#eba3b2", ms: 12000, x: [0.6, -0.1], y: [0.1, -0.5] },
  { color: "#c9a3d6", ms: 15000, x: [0.15, 0.75], y: [0.3, -0.3] },
];

export function Shine({ disabled = false }: { disabled?: boolean }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const awake = useAwake();
  const reduced = useReducedMotion();
  const clock = useDriftClock(awake && !disabled && !reduced);
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, opacity: disabled ? 0 : 1 }}
    >
      {!!size.w && POOLS.map((p, i) => <Pool key={i} pool={p} w={size.w} h={size.h} clock={clock} />)}
    </Animated.View>
  );
}

function Pool({ pool, w, h, clock }: { pool: (typeof POOLS)[number]; w: number; h: number; clock: SharedValue<number> }) {
  const d = w * 0.75;
  const move = useAnimatedStyle(() => {
    // Back and forth over pool.ms with a sine ease, like a reversing loop.
    const t = 0.5 - Math.cos((Math.PI * clock.get()) / pool.ms) / 2;
    return {
      transform: [
        { translateX: (pool.x[0] + (pool.x[1] - pool.x[0]) * t) * w },
        { translateY: (pool.y[0] + (pool.y[1] - pool.y[0]) * t) * h },
        { scale: 0.9 + 0.2 * t },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        move,
        {
          position: "absolute",
          left: 0,
          top: (h - d) / 2,
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundImage: `radial-gradient(circle, ${pool.color}cc 0%, ${pool.color}55 40%, ${pool.color}00 70%)`,
        },
      ]}
    />
  );
}
