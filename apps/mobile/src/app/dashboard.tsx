import React, { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import portal from "../../../../config/portal.json";
import { colors, ui } from "../ui";
import { BackArrow } from "../components/BackArrow";

// The web dashboard, embedded so calls and tasks are reachable without leaving the app.
export default function DashboardScreen() {
  const [loading, setLoading] = useState(true);
  const { section } = useLocalSearchParams<{ section?: string }>();
  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1 }}>
      <View
        style={{ height: 64, justifyContent: "center", alignItems: "center" }}
      >
        <BackArrow onPress={() => router.dismissTo("/")} />
        <Text accessibilityRole="header" style={ui.title}>
          Dashboard
        </Text>
      </View>
      <WebView
        source={{
          uri: portal.url + (section === "settings" ? "/#settings" : ""),
        }}
        style={{ flex: 1, backgroundColor: colors.background }}
        onLoadEnd={() => setLoading(false)}
        domStorageEnabled
        sharedCookiesEnabled
        setSupportMultipleWindows={false}
      />
      {loading && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <ActivityIndicator color={colors.accent} />
        </View>
      )}
    </SafeAreaView>
  );
}
