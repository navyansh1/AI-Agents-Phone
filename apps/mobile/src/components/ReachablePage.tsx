import React from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Screen } from "./Screen";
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
      <Screen>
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
      </Screen>
    </KeyboardAvoidingView>
  );
}
