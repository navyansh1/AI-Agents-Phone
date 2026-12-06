import React, { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import portal from "../../../../config/portal.json";
import { colors } from "../ui";
import { BackArrow } from "../components/BackArrow";

// The web dashboard in its in-app mode (?app=1): full screen, plum, no web chrome.
export default function WebDashboardScreen() {
  const [loading, setLoading] = useState(true);
  const { section } = useLocalSearchParams<{ section?: string }>();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <WebView
        source={{
          uri: `${portal.url}/dashboard/?app=1${section === "settings" || section === "tasks" ? `#${section}` : ""}`,
        }}
        injectedJavaScriptBeforeContentLoaded={`document.documentElement.style.setProperty("--app-top","${insets.top}px");true;`}
        style={{ flex: 1, backgroundColor: colors.background }}
        containerStyle={{ backgroundColor: colors.background }}
        onLoadEnd={() => setLoading(false)}
        domStorageEnabled
        sharedCookiesEnabled
        setSupportMultipleWindows={false}
        overScrollMode="never"
      />
      <View
        style={{
          position: "absolute",
          top: insets.top + 6,
          left: 0,
          width: 72,
          height: 44,
          justifyContent: "center",
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 12,
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "#241e2899",
          }}
        />
        <BackArrow onPress={() => router.back()} />
      </View>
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
    </View>
  );
}
