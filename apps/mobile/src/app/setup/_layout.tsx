import { Stack } from "expo-router";
import { useReducedMotion } from "../../useReducedMotion";
import { SetupProvider } from "../../setup";
export default function SetupLayout() {
  const reduced = useReducedMotion();
  return (
    <SetupProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: reduced ? "none" : "slide_from_right",
          contentStyle: { backgroundColor: "transparent" },
        }}
      />
    </SetupProvider>
  );
}
