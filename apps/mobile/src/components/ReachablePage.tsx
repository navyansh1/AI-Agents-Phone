import React from "react";
import { router } from "expo-router";
import { KeyboardAvoidingView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ui } from "../ui";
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
        <View
          style={{
            width: "100%",
            maxWidth: 440,
            alignSelf: "center",
            paddingHorizontal: 24,
            paddingTop: 10,
            paddingBottom: 12,
          }}
        >
          <Button label="Back" onPress={() => router.dismissTo("/")} />
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
