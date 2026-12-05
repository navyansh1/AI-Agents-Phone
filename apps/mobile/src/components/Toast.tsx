// Ported from Refero: a pill that nudges ~20 px down from the top, sits briefly and fades out.
// It is the single funnel for "that worked" (success haptic + chime) and "that didn't"
// (warning sound, rose accent). Never covers the bottom controls.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { colors, ui } from "../ui";
import { playSound, type SoundName } from "../sound";

type Toast = { id: number; message: string; bad: boolean };
const ToastContext = createContext<(message: string, sound?: SoundName) => void>(() => {});
export const useToast = () => useContext(ToastContext);

const VISIBLE_MS = 2400;
const GREEN = "#4ade80";
// Messages are plain strings app-wide; these words mark the ones that report a problem.
const looksBad = (m: string) =>
  /\b(fail|failed|couldn'?t|could not|can'?t|cannot|error|offline|invalid|missing|not |no |need|denied|unavailable|too )/i.test(m);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((message: string, sound?: SoundName) => {
    const bad = looksBad(message);
    void Haptics.notificationAsync(bad ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => {});
    playSound(sound ?? (bad ? "error" : "saved"));
    setToast({ id: Date.now(), message, bad });
  }, []);
  useEffect(() => {
    if (!toast) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {!!toast && <ToastView key={toast.id} toast={toast} />}
    </ToastContext.Provider>
  );
}

function ToastView({ toast }: { toast: Toast }) {
  const insets = useSafeAreaInsets();
  // A small nudge down with no bounce, like a system notification.
  const offset = useSharedValue(-20);
  const opacity = useSharedValue(0);
  useEffect(() => {
    offset.set(withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) }));
    opacity.set(withTiming(1, { duration: 200 }));
  }, [offset, opacity]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }], opacity: opacity.value }));
  const tone = toast.bad ? colors.danger : GREEN;
  return (
    <Animated.View
      exiting={FadeOut.duration(200)}
      pointerEvents="none"
      style={[
        style,
        {
          position: "absolute",
          top: insets.top + 8,
          left: 16,
          right: 16,
          zIndex: 2000,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: 999,
          backgroundColor: "#2c2330",
          borderWidth: 1,
          borderColor: toast.bad ? "#efb4a966" : "#4ade8066",
          boxShadow: `0 4px 18px 0 ${toast.bad ? "#efb4a933" : "#4ade8033"}`,
        },
      ]}
    >
      <Animated.View entering={FadeIn.duration(180)} style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: tone, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: colors.background, fontFamily: "Allo-Bold", fontSize: 13, lineHeight: 16 }}>{toast.bad ? "!" : "✓"}</Text>
        </View>
        <Text accessibilityLiveRegion="polite" numberOfLines={2} style={[ui.body, { color: colors.text, fontFamily: "Allo-SemiBold", flex: 1 }]}>
          {toast.message}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}
