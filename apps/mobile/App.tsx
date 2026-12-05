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
import { Screen } from "./src/components/Screen";
import { Agent, isDevicePreview, runtimePermissions } from "./src/agent";
import { Button, Disclosure, colors, InfoRow, Collapse, ui } from "./src/ui";
import { Wordmark } from "./src/components/Wordmark";
import { AgentOrb } from "./src/components/AgentOrb";
import { serverReady } from "./src/server";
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
    <Screen>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[ui.page, ui.centered]}
      >
        <View style={s.header}>
          <View style={s.brand}>
            <Wordmark />
          </View>
        </View>
        {isDevicePreview && (
          <Text style={ui.note}>Preview · calls disabled</Text>
        )}
        <View style={[ui.section, { alignItems: "stretch" }]}>
          <AgentOrb state={status.callActive ? "call" : status.service ? "on" : "off"} />
          <Text style={[ui.title, { textAlign: "center", fontSize: 22 }]}>
            {status.callActive
              ? "On a call"
              : status.service
                ? "Answering your calls"
                : workspace
                  ? "Agent paused"
                  : "Set up your phone"}
          </Text>
          <Text style={[ui.note, { textAlign: "center", marginTop: -6 }]}>
            {status.callActive
              ? "DialSonic is talking. Open the dashboard to follow along."
              : status.service
                ? "DialSonic is listening, even with the screen locked."
                : workspace
                  ? "Start the agent to let DialSonic take calls."
                  : "A few steps and your phone becomes an AI calling agent."}
          </Text>
          {workspace ? (
            <Button
              label={status.service ? "Pause agent" : "Start agent"}
              onPress={() => void toggle()}
              primary={!status.service}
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
          {!!workspace && (!permissions || !status.defaultDialer) && (
            <Link href="/setup" asChild>
              <Button label="Finish phone access" icon="workspace" leading />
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
          <Collapse open={phoneDetails}>
              <InfoRow label="Device" value={status.model || "Checking…"} />
              {!!status.message && status.message !== "Not started" && (
                <InfoRow label="Agent" value={status.message} />
              )}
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
                value={status.defaultDialer ? "DialSonic" : "Setup needed"}
              />
              <InfoRow
                label="Battery access"
                value={
                  status.batteryUnrestricted
                    ? "Unrestricted"
                    : "Review settings"
                }
              />
            </Collapse>
        </View>
        <View style={ui.section}>
          {!!workspace && serverReady && (
            <Link href="/ask" asChild>
              <Button label="Ask DialSonic" icon="phone" leading />
            </Link>
          )}
          <Link href="/qualification" asChild>
            <Button label="Test call" icon="phone" leading />
          </Link>
          <Link href="/dashboard" asChild>
            <Button label="Dashboard" icon="dashboard" leading />
          </Link>
          <Link href="/settings" asChild>
            <Button label="Settings" icon="settings" leading />
          </Link>
        </View>
      </ScrollView>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </Screen>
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
  dot: { height: 8, width: 8, borderRadius: 4, backgroundColor: "#8a7a85" },
});
