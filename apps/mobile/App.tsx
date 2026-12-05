import React, { useCallback, useState } from "react";
import { Link, router, useFocusEffect } from "expo-router";
import {
  AppState,
  Linking,
  PermissionsAndroid,
  Pressable,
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
import { CountUp, Enter, Swap } from "./src/motion";
import { serverReady } from "./src/server";
import { needsYou } from "./src/components/ForYou";
import { query, useLive, type Call, type Device } from "./src/workspace";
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
  const recent = useLive(() => query<Call>("calls", "createdAt", true, 100), [] as Call[], 30_000);
  const [now] = useState(() => Date.now());
  const waiting = workspace ? needsYou(recent.data, now).length : 0;
  // Test call lives in Settings once call audio is verified.
  const phones = useLive(() => query<Device>("devices", null, false, 20), [] as Device[], 60_000);
  const verified = phones.data.some((d) => d.qualified);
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
          {/* Status cross-fades between Ready / On a call / Paused. */}
          <Swap id={status.callActive ? "call" : status.service ? "on" : workspace ? "off" : "setup"} style={{ gap: 12 }}>
          <AgentOrb state={status.callActive ? "call" : status.service ? "on" : "off"} />
          <Text style={ui.display}>
            {status.callActive
              ? "On a call"
              : status.service
                ? "Ready"
                : workspace
                  ? "Paused"
                  : "Set up your phone"}
          </Text>
          <Text style={[ui.note, { textAlign: "center", marginTop: -6 }]}>
            {status.callActive
              ? "DialSonic is talking"
              : status.service
                ? "Answers calls for you"
                : workspace
                  ? "Calls ring as normal"
                  : "Takes a few minutes"}
          </Text>
          </Swap>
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
        {waiting > 0 && (
          <Enter>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/dashboard", params: { tab: "For you" } })}
            style={({ pressed }) => [ui.surface, s.needs, pressed && { opacity: 0.8 }]}
          >
            <CountUp style={s.needsCount} value={waiting} />
            <Text style={[ui.label, { flex: 1 }]}>{waiting === 1 ? "person needs you" : "people need you"}</Text>
            <Text style={{ color: colors.accent, fontSize: 20 }}>›</Text>
          </Pressable>
          </Enter>
        )}
        <View style={ui.section}>
          {!!workspace && serverReady && (
            <Link href="/ask" asChild>
              <Button label="Ask DialSonic" icon="phone" leading />
            </Link>
          )}
          {!verified && (
            <Link href="/qualification" asChild>
              <Button label="Test call" icon="phone" leading />
            </Link>
          )}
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
  needs: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderWidth: 1, borderColor: colors.accent },
  needsCount: { color: colors.accent, fontFamily: "Display", fontSize: 34, minWidth: 24, textAlign: "center" },
});
