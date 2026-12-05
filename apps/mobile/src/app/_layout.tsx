import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { ActivityIndicator, Text, View } from "react-native";
import { colors } from "../ui";
import { useReducedMotion } from "../useReducedMotion";
import { HazeBackground } from "../components/HazeBackground";
import { FirstLaunch } from "../components/FirstLaunch";
import { ToastProvider } from "../components/Toast";
import { KeyboardProvider } from "react-native-keyboard-controller";
export default function RootLayout() {
  const [loaded, error] = useFonts({
    Allo: require("../../assets/fonts/Allo-Rounded-Regular.ttf"),
    "Allo-SemiBold": require("../../assets/fonts/Allo-Rounded-SemiBold.ttf"),
    "Allo-Bold": require("../../assets/fonts/Allo-Rounded-Bold.ttf"),
    // Impact-style condensed display face for titles, status and numbers (Anton, SIL OFL).
    Display: require("../../assets/fonts/Anton-Regular.ttf"),
  });
  const reduced = useReducedMotion();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <HazeBackground />
      <StatusBar style="light" />
      {!loaded && !error ? (
        <View
          style={{ flex: 1, justifyContent: "center", alignItems: "center" }}
        >
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <KeyboardProvider>
          <ToastProvider>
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
                animation: reduced ? "none" : "fade",
              }}
            >
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen
                name="setup"
                options={{
                  headerShown: false,
                  animation: "none",
                  gestureEnabled: false,
                }}
              />
              <Stack.Screen
                name="qualification"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="settings"
                options={({ route }) => ({
                  headerShown: false,
                  animation: reduced ? "none" : (route.params as { section?: string } | undefined)?.section ? "slide_from_right" : "fade",
                })}
              />
              <Stack.Screen name="legal" options={{ headerShown: false }} />
              <Stack.Screen name="dashboard" options={{ headerShown: false }} />
              <Stack.Screen name="call" options={{ headerShown: false }} />
              <Stack.Screen name="web" options={{ headerShown: false }} />
              <Stack.Screen name="ask" options={{ headerShown: false }} />
              <Stack.Screen name="knowledge" options={{ headerShown: false }} />
              <Stack.Screen name="campaign" options={{ headerShown: false }} />
              <Stack.Screen name="connect" options={{ headerShown: false }} />
            </Stack>
            <FirstLaunch />
          </ToastProvider>
        </KeyboardProvider>
      )}
    </View>
  );
}
