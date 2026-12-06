import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { AgentToggle } from "./src/components/AgentToggle";
import { needsYou } from "./src/components/ForYou";
import { query, useLive, type Call, type Device } from "./src/workspace";
import { FeedbackSheet } from "./src/components/BottomSheet";
import { useToast } from "./src/components/Toast";
import portal from "../../config/portal.json";
import { syncPrompts } from "./src/prompts";

export default function App() {
  const toast = useToast();
  const [status, setStatus] = useState<any>({});
  // Call scripts ship with the app: whenever the agent is running, make sure it has the current ones.
  useEffect(() => {
    if (status.service) void syncPrompts();
  }, [status.service]);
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
  const [deviceId, setDeviceId] = useState("");
  // A clean stop marks this phone "stopped". If its record still says "running" while the service is gone, Android
  // killed the agent (for example Samsung's Phone app took the default role), so it comes back once the role does.
  const wasOn = useRef(false);
  wasOn.current = phones.data.some((d) => d.id === deviceId && d.status === "running");
  const askedForRole = useRef(false);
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
    const next = JSON.parse(native);
    setStatus(next);
    const saved = JSON.parse(settings);
    // Guests (no account) are set up too; they just have no email.
    setWorkspace(saved.email || (saved.anonymous ? "guest" : ""));
    setDeviceId(saved.deviceId || "");
    setPermissions(grants.every(Boolean));
    if (askedForRole.current && next.defaultDialer) {
      askedForRole.current = false;
      if (!next.service && wasOn.current && grants.every(Boolean)) {
        await Agent.start();
        toast("DialSonic is your phone app again · agent on");
        setStatus(JSON.parse(await Agent.status()));
      } else toast("DialSonic is your phone app again");
    }
  }, [toast]);
  // Only the default phone app is missing (another dialer took it): ask Android directly, no setup screens.
  const restorePhoneApp = async () => {
    askedForRole.current = true;
    try {
      await Agent.requestDialer();
    } catch (error) {
      askedForRole.current = false;
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };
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
      <View style={[s.header, { paddingTop: 28 }]}>
        <View style={s.brand}>
          <Wordmark />
        </View>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[ui.page, { flexGrow: 1, paddingBottom: 28 }]}
      >
        {/* Status and the agent button centre in the space above; Dashboard and Settings sit low for the thumb. */}
        <View style={{ flex: 1, justifyContent: "center", gap: 20, paddingBottom: 56 }}>
        {isDevicePreview && (
          <Text style={ui.note}>Preview · calls disabled</Text>
        )}
        <View style={[ui.section, { alignItems: "stretch" }]}>
          {/* Status cross-fades between Ready / On a call / Paused. */}
          <Swap id={status.callActive ? "call" : status.service ? "on" : workspace ? "off" : "setup"} style={{ gap: 12 }}>
          <View style={{ transform: [{ translateY: -28 }, { translateX: -14 }] }}><AgentOrb state={status.callActive ? "call" : status.service ? "on" : "off"} /></View>
          {/* "Set up your phone" wraps at display size; a smaller title keeps it on one line. */}
          <Text style={[ui.display, !workspace && !status.service && !status.callActive && { fontSize: 32, lineHeight: 42 }]}>
            {status.callActive
              ? "On a call"
              : status.service
                ? "Ready"
                : workspace
                  ? "Paused"
                  : "Set up your phone"}
          </Text>

          </Swap>
          {/* A running agent is set up by definition, so never show "Set up phone" next to "Ready". */}
          {workspace || status.service ? (
            <AgentToggle
              running={Boolean(status.service)}
              onPress={() => void toggle()}
              disabled={busy || (!status.service && (!permissions || !status.defaultDialer))}
            />
          ) : (
            <Link href="/setup" asChild>
              <Button label="Set up phone" icon="workspace" primary />
            </Link>
          )}
          {!!workspace && permissions && !status.defaultDialer && (
            <Button label="Make DialSonic your phone app" icon="workspace" leading onPress={() => void restorePhoneApp()} />
          )}
          {!!workspace && !permissions && (
            <Link href="/setup/access" asChild>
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
        </View>
        <View style={ui.section}>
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
