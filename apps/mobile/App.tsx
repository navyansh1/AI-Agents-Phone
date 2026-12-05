import React, { useCallback, useState } from "react";
import { Link, useFocusEffect } from "expo-router";
import {
  AppState,
  Image,
  Linking,
  PermissionsAndroid,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Agent, isDevicePreview, runtimePermissions } from "./src/agent";
import { Button, colors, InfoRow, ui } from "./src/ui";
import portal from "../../config/portal.json";

export default function App() {
  const [status, setStatus] = useState<any>({});
  const [workspace, setWorkspace] = useState("");
  const [permissions, setPermissions] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const [native, settings, grants] = await Promise.all([
      Agent.status(),
      Agent.settings(),
      Promise.all(
        runtimePermissions.map((item) =>
          PermissionsAndroid.check(item.permission),
        ),
      ),
    ]);
    setStatus(JSON.parse(native));
    setWorkspace(JSON.parse(settings).email || "");
    setPermissions(grants.every(Boolean));
  }, []);
  useFocusEffect(
    useCallback(() => {
      const check = () => {
        if (AppState.currentState === "active")
          void refresh().catch((error) => setMessage(String(error)));
      };
      check();
      const timer = setInterval(check, 3000);
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") check();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [refresh]),
  );
  const toggle = async () => {
    setBusy(true);
    try {
      await (status.service ? Agent.stop() : Agent.start());
      setMessage(status.service ? "Stopping agent…" : "Starting agent…");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
      <ScrollView contentContainerStyle={ui.page}>
        <View style={s.header}>
          <View style={s.brand}>
            <Image
              source={require("./assets/linekeeper-logo.png")}
              style={s.logo}
              accessible={false}
            />
            <Text style={s.wordmark}>Linekeeper</Text>
          </View>
          <Link href="/settings" accessibilityRole="link" style={s.settings}>
            Settings
          </Link>
        </View>
        {isDevicePreview && (
          <Text style={ui.note}>
            UI preview · SIM calls and saving are disabled.
          </Text>
        )}
        <View style={[ui.section, { paddingVertical: 12 }]}>
          <View style={s.statusLine}>
            <View
              style={[
                s.dot,
                status.service && { backgroundColor: colors.accent },
              ]}
            />
            <Text style={ui.body}>
              {status.callActive
                ? "Call in progress"
                : status.service
                  ? "Agent running"
                  : "Agent stopped"}
            </Text>
          </View>
          <Text style={ui.title}>
            {status.service
              ? "Listening for calls"
              : workspace
                ? "Your phone, ready"
                : "Meet your receptionist"}
          </Text>
          <Text style={ui.body}>
            {workspace
              ? status.message || "Start the agent when you’re ready."
              : "Connect your workspace and choose how calls are handled."}
          </Text>
          {workspace ? (
            <Button
              label={status.service ? "Stop agent" : "Start agent"}
              onPress={() => void toggle()}
              primary={!status.service}
              danger={Boolean(status.service)}
              disabled={
                busy ||
                (!status.service && (!permissions || !status.defaultDialer))
              }
            />
          ) : (
            <Link href="/setup" asChild>
              <Button label="Set up Linekeeper" primary />
            </Link>
          )}
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={ui.message}>
              {message}
            </Text>
          )}
        </View>
        <View style={ui.section}>
          <Text style={ui.heading}>This phone</Text>
          <View>
            <InfoRow label="Device" value={status.model || "Checking…"} />
            <InfoRow
              label="Workspace"
              value={workspace ? "Saved on phone" : "Not configured"}
            />
            <InfoRow
              label="Permissions"
              value={permissions ? "Granted" : "Setup needed"}
            />
            <InfoRow
              label="Default phone app"
              value={status.defaultDialer ? "Linekeeper" : "Setup needed"}
            />
            <InfoRow
              label="Battery access"
              value={
                status.batteryUnrestricted ? "Unrestricted" : "Review settings"
              }
            />
          </View>
        </View>
        <View style={ui.section}>
          {!!workspace && (
            <Link href="/setup" asChild>
              <Button label="Edit phone setup" />
            </Link>
          )}
          <Link href="/qualification" asChild>
            <Button label="Test call audio" />
          </Link>
          <Button
            label="Open dashboard ↗"
            onPress={() => void Linking.openURL(portal.url)}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 9, flexShrink: 1 },
  logo: { width: 34, height: 34, tintColor: "white" },
  wordmark: {
    color: "white",
    fontFamily: "Allo-Bold",
    fontSize: 27,
    letterSpacing: -0.7,
  },
  settings: {
    color: colors.accent,
    paddingVertical: 14,
    fontSize: 14,
    fontFamily: "Allo",
  },
  statusLine: { flexDirection: "row", alignItems: "center", gap: 9 },
  dot: { height: 8, width: 8, borderRadius: 4, backgroundColor: "#7e9084" },
});
