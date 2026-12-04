import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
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
import * as Application from "expo-application";
import * as Updates from "expo-updates";
import Constants from "expo-constants";
import { Agent, runtimePermissions } from "../agent";
import { release } from "../release";

export default function SettingsScreen() {
  const [grants, setGrants] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState<any>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { isUpdatePending, isUpdateAvailable } = Updates.useUpdates();
  const refresh = useCallback(async () => {
    const results = await Promise.all(
      runtimePermissions.map(
        async (item) =>
          [
            item.permission,
            await PermissionsAndroid.check(item.permission),
          ] as const,
      ),
    );
    setGrants(Object.fromEntries(results));
    if (Agent) setStatus(JSON.parse(await Agent.status()));
  }, []);
  useFocusEffect(
    useCallback(() => {
      void refresh().catch(() => {});
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") void refresh().catch(() => {});
      });
      return () => subscription.remove();
    }, [refresh]),
  );
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    try {
      setMessage(
        (await fn()) || "Settings opened. Return here after choosing.",
      );
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const button = (
    label: string,
    fn: () => Promise<string | void>,
    disabled = false,
  ) => (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={() => void run(fn)}
      style={[s.button, (busy || disabled) && { opacity: 0.45 }]}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
  const row = (label: string, value: string, reason?: string) => (
    <View key={label} style={s.row}>
      <View style={{ flex: 1 }}>
        <Text style={s.label}>{label}</Text>
        {reason && <Text style={s.note}>{reason}</Text>}
      </View>
      <Text selectable style={s.value}>
        {value}
      </Text>
    </View>
  );
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Text style={s.eyebrow}>YOUR DEVICE, READY TO ANSWER</Text>
      <Text style={s.title}>Settings & updates</Text>
      <View style={s.card}>
        <Text style={s.heading}>App information</Text>
        {row(
          "Version number",
          Application.nativeApplicationVersion ||
            Constants.expoConfig?.version ||
            "Development",
        )}
        {row("Build number", Application.nativeBuildVersion || "Not installed")}
        {row(
          "OTA number",
          Updates.isEnabled
            ? Updates.isEmbeddedLaunch
              ? "0 · bundled with APK"
              : String(release.otaSequence)
            : "Development mode",
        )}
        {row("OTA update ID", Updates.updateId || "Bundled / development")}
        {row("Update channel", Updates.channel || "Development")}
        {row("Runtime version", Updates.runtimeVersion || "Development")}
        {row("Release", release.label)}
        {row(
          "Update created",
          Updates.createdAt?.toLocaleString() || "Bundled with APK",
        )}
      </View>
      <View style={s.card}>
        <Text style={s.heading}>Over-the-air updates</Text>
        <Text style={s.body}>
          Interface and image improvements can arrive without reinstalling.
          Phone permissions, call services and other native changes require a
          new APK.
        </Text>
        {button("Check for updates", async () => {
          if (!Updates.isEnabled)
            throw new Error(
              "OTA updates are available in the installed release APK.",
            );
          const result = await Updates.checkForUpdateAsync();
          return result.isAvailable
            ? "An update is available. Download it below."
            : "You are up to date.";
        })}
        {button(
          isUpdatePending ? "Update downloaded" : "Download update",
          async () => {
            await Updates.fetchUpdateAsync();
            return "Downloaded. Stop the agent and finish all calls before applying.";
          },
          !isUpdateAvailable || isUpdatePending,
        )}
        {button(
          "Apply downloaded update",
          async () => {
            const current = JSON.parse(await Agent.status());
            if (current.callActive || current.service)
              throw new Error(
                "Finish the call and stop the agent from the device console first.",
              );
            await Updates.reloadAsync();
          },
          !isUpdatePending,
        )}
        <Text style={s.note}>
          Updates never automatically restart a call. Applying an update is
          blocked while the agent or a call is active. Launch checks may
          download a compatible update for the next app start.
        </Text>
      </View>
      <View style={s.card}>
        <Text style={s.heading}>Android permissions</Text>
        {runtimePermissions.map((item) =>
          row(
            item.label,
            grants[item.permission] ? "Granted" : "Needed",
            item.reason,
          ),
        )}
        {button("Grant required permissions", async () => {
          const result = await PermissionsAndroid.requestMultiple(
            runtimePermissions.map((item) => item.permission),
          );
          return Object.values(result).every(
            (value) => value === PermissionsAndroid.RESULTS.GRANTED,
          )
            ? "All runtime permissions granted."
            : "Some permissions are still missing. If Android stopped asking, open app settings below.";
        })}
        {button("Open app permissions", async () => {
          await Linking.openSettings();
        })}
      </View>
      <View style={s.card}>
        <Text style={s.heading}>Calling & background access</Text>
        {row(
          "Default phone app",
          status.defaultDialer ? "Set" : "Needed",
          "Lets Android send incoming and outgoing calls to Linekeeper, including when locked.",
        )}
        {button("Set default phone app", async () => {
          await Agent.requestDialer();
        })}
        {row(
          "Full-screen incoming calls",
          status.fullScreenIntent ? "Allowed" : "Needed",
          "Allows the incoming call screen over the lock screen.",
        )}
        {button("Manage full-screen calls", async () => {
          await Agent.fullScreenSettings();
        })}
        {row("Call notifications", status.notifications ? "Allowed" : "Needed")}
        {button("Manage notifications", async () => {
          await Agent.notificationSettings();
        })}
        {row(
          "Battery optimization",
          status.batteryUnrestricted ? "Unrestricted" : "Review settings",
          "Choose Unrestricted and add Linekeeper to Samsung’s Never sleeping apps.",
        )}
        {button("Manage battery access", async () => {
          await Agent.batterySettings();
        })}
        <Text style={s.note}>
          Internet, network state, phone-call foreground service, wake lock,
          audio routing settings and reboot reminders are declared in the app.
          Android grants these normal permissions at installation.
          Default-dialer access is still required for the phone-call service.
          The ADB audio helper has a separate setup; permissions alone cannot
          unlock SIM audio.
        </Text>
      </View>
      <Text accessibilityLiveRegion="polite" style={s.message}>
        {message}
      </Text>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { padding: 22, paddingBottom: 60, gap: 18 },
  eyebrow: { color: "#adc5b7", letterSpacing: 1.5, fontSize: 11 },
  title: { color: "#f3f6ef", fontSize: 30, fontWeight: "700" },
  card: {
    backgroundColor: "#182b22",
    padding: 18,
    borderRadius: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: "#32493b",
  },
  heading: { color: "#edf5e7", fontSize: 21, fontWeight: "600" },
  row: {
    gap: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#38503f",
    paddingBottom: 12,
  },
  label: { color: "#dae8d5", fontSize: 15, fontWeight: "600" },
  value: { color: "#c7e9a8", fontSize: 14, flexShrink: 1 },
  body: { color: "#c0d1c5", fontSize: 15, lineHeight: 23 },
  note: { color: "#a9beae", fontSize: 13, lineHeight: 20, marginTop: 4 },
  button: {
    backgroundColor: "#d5edb3",
    padding: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonText: { color: "#15251b", fontSize: 15, fontWeight: "600" },
  message: { color: "#e0edcc", fontSize: 15, lineHeight: 23 },
});
