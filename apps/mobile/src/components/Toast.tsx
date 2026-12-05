// Refero's single confirmation funnel and short pill entrance, adapted to the
// Animated module already in this APK. Quiet feedback does not take call audio.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Animated, Pressable, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, ui } from "../ui";
import { useReducedMotion } from "../useReducedMotion";
const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<{ message: string; id: number } | null>(
    null,
  );
  const [entry] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const show = useCallback(
    (message: string) => setToast({ message, id: Date.now() }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    entry.setValue(reduced ? 1 : 0);
    const animation = Animated.timing(entry, {
      toValue: 1,
      duration: reduced ? 0 : 300,
      useNativeDriver: true,
    });
    animation.start();
    const timer = setTimeout(() => setToast(null), 4500);
    return () => {
      animation.stop();
      clearTimeout(timer);
    };
  }, [toast, entry, reduced]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <Animated.View
          style={{
            position: "absolute",
            bottom: insets.bottom + 90,
            left: 24,
            right: 24,
            alignItems: "center",
            zIndex: 200,
            opacity: entry,
            transform: [
              {
                translateY: entry.interpolate({
                  inputRange: [0, 1],
                  outputRange: [12, 0],
                }),
              },
            ],
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${toast.message}. Dismiss`}
            onPress={() => setToast(null)}
            style={{
              maxWidth: 400,
              paddingHorizontal: 20,
              paddingVertical: 14,
              backgroundColor: "#2c2330",
              borderWidth: 0.75,
              borderColor: "#bdaab9",
              borderRadius: 28,
            }}
          >
            <Text
              accessibilityLiveRegion="polite"
              style={[ui.body, { color: colors.text }]}
            >
              {toast.message}
            </Text>
          </Pressable>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}
