import React, { useCallback, useState } from "react";
import { Link, useFocusEffect } from "expo-router";
import {
  AppState,
  Linking,
  PermissionsAndroid,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Agent, isDevicePreview, runtimePermissions } from "./src/agent";
import { Button, Disclosure, colors, InfoRow, Reveal, ui } from "./src/ui";
import { Wordmark } from "./src/components/Wordmark";
import { FeedbackSheet } from "./src/components/BottomSheet";
import { useToast } from "./src/components/Toast";
import portal from "../../config/portal.json";

export default function App() {
  const toast = useToast();
  const [status, setStatus] = useState<any>({});
  const [workspace, setWorkspace] = useState("");
  const [permissions, setPermissions] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [phoneDetails, setPhoneDetails] = useState(false);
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
      toast(status.service ? "Agent stopped" : "Starting agent…");
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={[ui.page, ui.centered]}>
        <View style={s.header}>
          <View style={s.brand}>
            <Wordmark />
          </View>
        </View>
        {isDevicePreview && (
          <Text style={ui.note}>Preview · calls disabled</Text>
        )}
        <View style={[ui.section, { paddingVertical: 12 }]}>
          <View style={s.statusLine}>
            <View
              style={[
                s.dot,
                status.service && { backgroundColor: colors.accent },
              ]}
            />
            <Text style={ui.title}>
              {status.callActive
                ? "Call in progress"
                : status.service
                  ? "Agent running"
                  : workspace
                    ? "Agent stopped"
                    : "Set up your phone"}
            </Text>
          </View>
          {!!workspace &&
            status.message &&
            status.message !== "Not started" && (
              <Text style={ui.note}>{status.message}</Text>
            )}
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
              <Button label="Set up phone" icon="workspace" primary />
            </Link>
          )}
        </View>
        <View style={ui.section}>
          <Disclosure
            label="Phone details"
            icon="device"
            expanded={phoneDetails}
            onPress={() => setPhoneDetails(!phoneDetails)}
          />
          {phoneDetails && (
            <Reveal>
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
                  status.batteryUnrestricted
                    ? "Unrestricted"
                    : "Review settings"
                }
              />
            </Reveal>
          )}
        </View>
        <View style={ui.section}>
          {!!workspace && (
            <Link href="/setup" asChild>
              <Button
                label={
                  !permissions || !status.defaultDialer
                    ? "Finish phone access"
                    : "Phone setup"
                }
                icon="workspace"
                leading
              />
            </Link>
          )}
          <Link href="/qualification" asChild>
            <Button label="Test call audio" icon="phone" leading />
          </Link>
          <Button
            label="Open dashboard ↗"
            icon="dashboard"
            leading
            onPress={() => void Linking.openURL(portal.url)}
          />
          <Link href="/settings" asChild>
            <Button label="Settings" icon="settings" leading />
          </Link>
        </View>
      </ScrollView>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 9, flexShrink: 1 },
  logo: { width: 30, height: 30, tintColor: "white" },
  wordmark: {
    color: "white",
    fontFamily: "Allo-Bold",
    fontSize: 23,
    letterSpacing: -0.7,
  },
  settings: {
    color: colors.accent,
    paddingVertical: 14,
    fontSize: 14,
    fontFamily: "Allo",
  },
  statusLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  dot: { height: 8, width: 8, borderRadius: 4, backgroundColor: "#7e9084" },
});
