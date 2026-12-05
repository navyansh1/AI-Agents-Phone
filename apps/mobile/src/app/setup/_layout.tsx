import React from "react";
import { Stack, router, usePathname } from "expo-router";
import { Animated, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Screen } from "../../components/Screen";
import { SetupProvider } from "../../setup";
import { SetupProgress } from "../../components/SetupProgress";
import { Wordmark } from "../../components/Wordmark";
import { BackArrow } from "../../components/BackArrow";
import {
  SETUP_HEADER_HEIGHT,
  SetupScrollProvider,
  useSetupScroll,
} from "../../components/SetupScroll";

// Wordmark and dots float above the page; content scrolls beneath and they fade away.
function FloatingHeader({ step }: { step: number }) {
  const scrollY = useSetupScroll();
  // Absolute children ignore the screen's safe-area padding, so offset by the inset directly.
  const insets = useSafeAreaInsets();
  const fade = { inputRange: [20, 80], extrapolate: "clamp" as const };
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: insets.top,
        left: 0,
        right: 0,
        height: SETUP_HEADER_HEIGHT,
        zIndex: 2,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 20,
      }}
    >
      <BackArrow
        label={step ? "Back" : "Close"}
        onPress={() => (step ? router.back() : router.dismissTo("/"))}
      />
      <Animated.View
        pointerEvents="none"
        style={{
          opacity: scrollY.interpolate({ ...fade, outputRange: [1, 0] }),
          transform: [
            {
              translateY: scrollY.interpolate({
                ...fade,
                outputRange: [0, -14],
              }),
            },
            {
              scale: scrollY.interpolate({ ...fade, outputRange: [1, 0.92] }),
            },
          ],
        }}
      >
        {/* Explicit width: without it the column shrinks to the dots and clips the wordmark. */}
        <View style={{ width: 240, alignItems: "center", gap: 12, padding: 8 }}>
          <Wordmark />
          <SetupProgress step={step} />
        </View>
      </Animated.View>
    </View>
  );
}
const routes = [
  "/setup",
  "/setup/receptionist",
  "/setup/calling",
  "/setup/access",
];
export default function SetupLayout() {
  const path = usePathname();
  const step = Math.max(0, routes.indexOf(path.replace(/\/$/, "")));
  return (
    <SetupProvider>
      <SetupScrollProvider>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <Screen>
            <FloatingHeader step={step} />
            <Stack
              screenOptions={{
                headerShown: false,
                animation: "none",
                gestureEnabled: false,
                contentStyle: { backgroundColor: "transparent" },
              }}
            />
          </Screen>
        </KeyboardAvoidingView>
      </SetupScrollProvider>
    </SetupProvider>
  );
}
