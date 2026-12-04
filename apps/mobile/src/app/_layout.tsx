import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Image, StyleSheet, View } from "react-native";

export default function RootLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: "#101c18" }}>
      <Image
        source={require("../../assets/sage-background.png")}
        resizeMode="cover"
        style={[
          StyleSheet.absoluteFill,
          { width: "100%", height: "100%", opacity: 0.12 },
        ]}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: "transparent" },
          headerStyle: { backgroundColor: "#14251d" },
          headerTintColor: "#eef5eb",
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: "Settings" }} />
      </Stack>
    </View>
  );
}
