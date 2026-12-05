import React from "react";
import { router } from "expo-router";
import { KeyboardAvoidingView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ui } from "../ui";
import { BackArrow } from "./BackArrow";
import { FocusScrollView } from "./FocusScrollView";
export function ReachablePage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1 }}>
        <View
          style={{ height: 64, justifyContent: "center", alignItems: "center" }}
        >
          <BackArrow onPress={() => router.dismissTo("/")} />
          <Text accessibilityRole="header" style={ui.title}>
            {title}
          </Text>
        </View>
        <FocusScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[ui.page, ui.centered]}
        >
          {children}
        </FocusScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
