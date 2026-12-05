import React from "react";
import { Stack, router, usePathname } from "expo-router";
import { KeyboardAvoidingView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SetupProvider } from "../../setup";
import { SetupProgress } from "../../components/SetupProgress";
import { Wordmark } from "../../components/Wordmark";
import { BackArrow } from "../../components/BackArrow";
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
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
          <View
            style={{
              height: 86,
              paddingHorizontal: 20,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <BackArrow
              label={step ? "Back" : "Close"}
              onPress={() => (step ? router.back() : router.dismissTo("/"))}
            />
            <View style={{ alignItems: "center", gap: 12 }}>
              <Wordmark />
              <SetupProgress step={step} />
            </View>
          </View>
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
    </SetupProvider>
  );
}
