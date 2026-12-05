import React from "react";
import { router } from "expo-router";
import { Text } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Screen } from "./Screen";
import { ui } from "../ui";
import { BackArrow } from "./BackArrow";
import { FocusScrollView } from "./FocusScrollView";
import { Enter } from "../motion";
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
        {/* One-handed layout (as in Refero): the back arrow and title sit with the content,
            which starts well below the top and centres vertically when it is short. */}
        <FocusScrollView
            showsVerticalScrollIndicator
            persistentScrollbar
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[ui.page, { flexGrow: 1, justifyContent: "center", paddingTop: "8%", gap: 28 }]}
        >
          <Enter style={{ gap: 6, marginBottom: 12 }}>
            <BackArrow inline onPress={() => (router.canGoBack() ? router.back() : router.dismissTo("/"))} />
            <Text accessibilityRole="header" style={[ui.title, { textAlign: "center", fontSize: 34, lineHeight: 42 }]}>
              {title}
            </Text>
          </Enter>
          <Enter index={1} style={{ gap: 24 }}>
            {children}
          </Enter>
        </FocusScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}
