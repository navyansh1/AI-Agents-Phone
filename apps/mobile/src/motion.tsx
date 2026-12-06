// Shared motion on the UI thread (Reanimated 4, already in the APK). Layout animations follow the
// phone's reduce-motion setting (ReduceMotion.System is Reanimated's default).
import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, type TextProps, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { colors } from "./ui";
import { useReducedMotion } from "./useReducedMotion";

export { Animated, FadeIn, FadeOut, LinearTransition, ZoomIn };

/** Content that rises and fades into place; `index` staggers list rows (capped so long lists stay quick). */
export function Enter({ children, index = 0, style }: { children: React.ReactNode; index?: number; style?: ViewStyle | ViewStyle[] }) {
  return (
    <Animated.View
      entering={FadeInDown.duration(360).delay(Math.min(index, 10) * 45).easing(Easing.out(Easing.cubic))}
      exiting={FadeOut.duration(180)}
      layout={LinearTransition.duration(260)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/** Cross-fades whenever `id` changes (status text, tab content). */
export function Swap({ id, children, style, fast = false }: { id: string; children: React.ReactNode; style?: ViewStyle | ViewStyle[]; fast?: boolean }) {
  // `fast` (dashboard tabs): quick fade in, no fade out, so switching feels instant.
  return (
    <Animated.View key={id} entering={FadeIn.duration(fast ? 120 : 260)} exiting={fast ? undefined : FadeOut.duration(160)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Numbers tick up to their value; `format` turns the number into text (e.g. rupees). */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString("en-IN"), ...text }: { value: number; format?: (n: number) => string } & TextProps) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced) return;
    const start = from.current;
    let frame = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 700);
      setShown(start + (value - start) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(step);
      else from.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);
  return <Text {...text}>{format(reduced ? value : shown)}</Text>;
}

/** Soft shimmer placeholder while data loads. */
export function Skeleton({ height = 64, style }: { height?: number; style?: ViewStyle }) {
  const pulse = useSharedValue(0.35);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(0.8, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [pulse]);
  const anim = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return <Animated.View style={[{ height, borderRadius: 16, backgroundColor: "#3a2e3c" }, anim, style]} />;
}

/** Three dots that pulse in turn while the assistant works. */
export function TypingDots() {
  return (
    <Animated.View style={{ flexDirection: "row", gap: 6, paddingVertical: 4 }}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 160} />
      ))}
    </Animated.View>
  );
}
function Dot({ delay }: { delay: number }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withRepeat(
      withSequence(withTiming(0, { duration: delay }), withTiming(-5, { duration: 260 }), withTiming(0, { duration: 260 })),
      -1,
    );
  }, [y, delay]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent }, anim]} />;
}

/** Pill whose fill, border and text colour animate when it is selected. */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    t.value = withTiming(on ? 1 : 0, { duration: 220 });
  }, [on, t]);
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], ["#332734", colors.accent]),
    borderColor: interpolateColor(t.value, [0, 1], ["#bdaab9", colors.accent]),
  }));
  const ink = useAnimatedStyle(() => ({ color: interpolateColor(t.value, [0, 1], [colors.text, colors.background]) }));
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress}>
      <Animated.View style={[{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 0.75 }, box]}>
        <Animated.Text style={[{ fontFamily: "Allo-SemiBold", fontSize: 13 }, ink]}>{label}</Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

/** Horizontal bar that grows from the left to `fraction` (0–1). */
export function GrowBar({ fraction, color = colors.accent }: { fraction: number; color?: string }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(Math.max(0.02, Math.min(1, fraction)), { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [fraction, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <Animated.View style={[{ height: 10, borderRadius: 5, backgroundColor: color }, anim]} />;
}

/**
 * Motion time in ms for endless decorative loops. Runs while `moving`; when it stops, the speed eases down to 0
 * (and back up on restart) so the motion glides to rest instead of freezing, then the frame callback switches
 * off so nothing runs per frame. Pair with useAwake() from src/idle.ts.
 */
export function useDriftClock(moving: boolean, rampMs = 1400) {
  const clock = useSharedValue(0);
  const speed = useSharedValue(0);
  const frame = useFrameCallback((f) => {
    clock.set(clock.get() + (f.timeSincePreviousFrame ?? 0) * speed.get());
  }, false);
  useEffect(() => {
    if (moving) {
      frame.setActive(true);
      speed.set(withTiming(1, { duration: rampMs, easing: Easing.inOut(Easing.sin) }));
      return;
    }
    speed.set(withTiming(0, { duration: rampMs, easing: Easing.inOut(Easing.sin) }));
    const off = setTimeout(() => frame.setActive(false), rampMs + 50);
    return () => clearTimeout(off);
  }, [moving, rampMs, frame, speed]);
  return clock;
}

