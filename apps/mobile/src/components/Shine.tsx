import React, { useEffect, useState } from "react";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";

// Slow liquid inside a gradient button: three soft colour pools drift on long, offset loops,
// so the surface is always gently moving and never repeats in an obvious way.
// The parent needs overflow "hidden" and a border radius. Still when the phone asks for reduced motion.
const POOLS = [
  { color: "#f9dcae", ms: 9000, x: [-0.25, 0.55], y: [-0.6, 0.2] },
  { color: "#eba3b2", ms: 12000, x: [0.6, -0.1], y: [0.1, -0.5] },
  { color: "#c9a3d6", ms: 15000, x: [0.15, 0.75], y: [0.3, -0.3] },
];

export function Shine({ disabled = false }: { disabled?: boolean }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, opacity: disabled ? 0 : 1 }}
    >
      {!!size.w && POOLS.map((p, i) => <Pool key={i} pool={p} w={size.w} h={size.h} />)}
    </Animated.View>
  );
}

function Pool({ pool, w, h }: { pool: (typeof POOLS)[number]; w: number; h: number }) {
  const t: SharedValue<number> = useSharedValue(0);
  useEffect(() => {
    t.set(withRepeat(withTiming(1, { duration: pool.ms, easing: Easing.inOut(Easing.sin) }), -1, true, undefined, ReduceMotion.System));
  }, [t, pool.ms]);
  const d = w * 0.75;
  const move = useAnimatedStyle(() => ({
    transform: [
      { translateX: (pool.x[0] + (pool.x[1] - pool.x[0]) * t.value) * w },
      { translateY: (pool.y[0] + (pool.y[1] - pool.y[0]) * t.value) * h },
      { scale: 0.9 + 0.2 * t.value },
    ],
  }));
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
