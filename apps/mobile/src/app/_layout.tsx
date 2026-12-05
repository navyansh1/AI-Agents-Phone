import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import { colors } from "../ui";
import { useReducedMotion } from "../useReducedMotion";
import { FirstLaunch } from "../components/FirstLaunch";
export default function RootLayout() {
  const [loaded, error] = useFonts({
    Allo: require("../../assets/fonts/Allo-Regular.otf"),
    "Allo-SemiBold": require("../../assets/fonts/Allo-SemiBold.otf"),
    "Allo-Bold": require("../../assets/fonts/Allo-Bold.otf"),
  });
  const reduced = useReducedMotion();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Image
        source={require("../../assets/sage-background.png")}
        resizeMode="cover"
        style={[
          StyleSheet.absoluteFill,
          { width: "100%", height: "100%", opacity: 0.09 },
        ]}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
      <StatusBar style="light" />
      {!loaded && !error ? (
        <View
          style={{ flex: 1, justifyContent: "center", alignItems: "center" }}
        >
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <>
          {!!error && (
            <Text style={{ color: colors.muted, padding: 10 }}>
              Font unavailable. Using system type.
            </Text>
          )}
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: "transparent" },
              headerStyle: { backgroundColor: colors.background },
              headerTintColor: colors.text,
              headerTitleStyle: { fontFamily: "Allo-SemiBold" },
              animation: reduced ? "none" : "slide_from_right",
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="setup" options={{ headerShown: false }} />
            <Stack.Screen
              name="qualification"
              options={{ title: "Call audio" }}
            />
            <Stack.Screen name="settings" options={{ title: "Settings" }} />
          </Stack>
          <FirstLaunch />
        </>
      )}
    </View>
  );
}
