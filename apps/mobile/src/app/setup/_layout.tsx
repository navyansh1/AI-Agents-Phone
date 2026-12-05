import React from "react";
import { Stack, router, usePathname } from "expo-router";
import { Animated, KeyboardAvoidingView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
  const fade = { inputRange: [0, 70], extrapolate: "clamp" as const };
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: 0,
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
          alignItems: "center",
          gap: 12,
          opacity: scrollY.interpolate({ ...fade, outputRange: [1, 0] }),
          transform: [
            {
              translateY: scrollY.interpolate({
                ...fade,
                outputRange: [0, -14],
              }),
            },
            { scale: scrollY.interpolate({ ...fade, outputRange: [1, 0.92] }) },
          ],
        }}
      >
        <Wordmark />
        <SetupProgress step={step} />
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
          <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
            <FloatingHeader step={step} />
            <Stack
              screenOptions={{
                headerShown: false,
                animation: "none",
                gestureEnabled: false,
                contentStyle: { backgroundColor: "transparent" },
              }}
            />
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SetupScrollProvider>
    </SetupProvider>
  );
}
