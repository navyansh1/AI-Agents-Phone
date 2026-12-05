import React, { useCallback, useState } from "react";
import { Link, useFocusEffect } from "expo-router";
import {
  AppState,
  Linking,
  PermissionsAndroid,
  Pressable,
  Text,
  View,
} from "react-native";
import * as Application from "expo-application";
import * as Updates from "expo-updates";
import Constants from "expo-constants";
import { Agent, isDevicePreview, runtimePermissions } from "../agent";
import { Button, Disclosure, InfoRow, Reveal, colors, ui } from "../ui";
import { ReachablePage } from "../components/ReachablePage";
import { FeedbackSheet } from "../components/BottomSheet";
import { useToast } from "../components/Toast";
import { pricingNote } from "../pricing";

type Access = {
  label: string;
  ok: boolean;
  value: string;
  action?: string;
  run?: () => Promise<unknown>;
};

export default function SettingsScreen() {
  const toast = useToast();
  const [grants, setGrants] = useState<Record<string, boolean>>({}),
    [status, setStatus] = useState<any>({}),
    [helper, setHelper] = useState("unpaired"),
    [control, setControl] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [details, setDetails] = useState(false),
    [access, setAccess] = useState(false);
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
    setStatus(JSON.parse(await Agent.status()));
    setHelper(await Agent.helperState().catch(() => "unpaired"));
    setControl(await Agent.phoneControl().catch(() => false));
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
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      const result = await fn();
      if (typeof result === "string" && result) toast(result);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  const missing = runtimePermissions.filter((item) => !grants[item.permission]);
  const items: Access[] = [
    {
      label: "Permissions",
      ok: !missing.length,
      value: missing.length ? `${missing.length} needed` : "Granted",
      action: "Allow",
      run: async () => {
        await PermissionsAndroid.requestMultiple(
          runtimePermissions.map((item) => item.permission),
        );
      },
    },
    {
      label: "Default phone app",
      ok: !!status.defaultDialer,
      value: status.defaultDialer ? "DialSonic" : "Needed",
      action: "Choose",
      run: () => Agent.requestDialer(),
    },
    {
      label: "Full-screen calls",
      ok: !!status.fullScreenIntent,
      value: status.fullScreenIntent ? "Allowed" : "Needed",
      action: "Open",
      run: () => Agent.fullScreenSettings(),
    },
    {
      label: "Notifications",
      ok: !!status.notifications,
      value: status.notifications ? "Allowed" : "Needed",
      action: "Open",
      run: () => Agent.notificationSettings(),
    },
    {
      label: "Battery",
      ok: !!status.batteryUnrestricted,
      value: status.batteryUnrestricted ? "Unrestricted" : "Needed",
      action: "Allow",
      run: () => Agent.batterySettings(),
    },
    {
      label: "Audio helper",
      ok: helper === "ready",
      value:
        helper === "ready"
          ? "Starts by itself"
          : "Turn on Developer options, then Wireless debugging",
      action: "Pair",
      run: async () => {
        await Agent.startPairing();
        return "Tap “Pair device with pairing code”, then type the code in the DialSonic notification.";
      },
    },
  ];
  const pending = items.filter((item) => !item.ok);

  const version = [
    Application.nativeApplicationVersion && !isDevicePreview
      ? Application.nativeApplicationVersion
      : Constants.expoConfig?.version || "dev",
    `build ${isDevicePreview ? "preview" : Application.nativeBuildVersion || "dev"}`,
    Updates.isEnabled && !Updates.isEmbeddedLaunch
      ? `update ${published(Updates.createdAt)}`
      : "bundled",
  ].join(" · ");

  return (
    <ReachablePage title="Settings">
      {isDevicePreview && (
        <Text style={ui.note}>Preview · device controls disabled</Text>
      )}

      <View style={ui.section}>
        <Text style={ui.heading}>Phone access</Text>
        {pending.length === 0 ? (
          <>
            <Disclosure
              label="All access granted"
              icon="shield"
              expanded={access}
              onPress={() => setAccess(!access)}
            />
            {access && (
              <Reveal>
                {items.map((item) => (
                  <InfoRow
                    key={item.label}
                    label={item.label}
                    value={item.value}
                  />
                ))}
                <Text style={ui.note}>
                  On Samsung, also add DialSonic to Never sleeping apps.
                </Text>
              </Reveal>
            )}
          </>
        ) : (
          pending.map((item) => (
            <View key={item.label} style={ui.accessRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ui.label}>{item.label}</Text>
                <Text style={ui.note}>{item.value}</Text>
              </View>
              <Button
                label={item.action || "Open"}
                disabled={busy || isDevicePreview}
                onPress={() => void run(item.run!)}
              />
            </View>
          ))
        )}
      </View>

      <View style={ui.divider} />

      <View style={ui.section}>
        <Text style={ui.heading}>Cost</Text>
        <Text style={ui.note}>
          {pricingNote}. Gemini audio only; your SIM plan covers the call.
        </Text>
      </View>

      <View style={ui.divider} />

      <View style={ui.section}>
        <Text style={ui.heading}>AI apps</Text>
        <Text style={ui.note}>
          Create a link and paste it into Claude, ChatGPT or any MCP connector.
        </Text>
        <View style={ui.accessRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={ui.label}>Allow phone control</Text>
            <Text style={ui.note}>
              Lets connected AI apps run commands on this phone. Only switchable
              here.
            </Text>
          </View>
          <Button
            label={control ? "On" : "Off"}
            primary={control}
            disabled={busy || isDevicePreview}
            onPress={() => void run(() => Agent.setPhoneControl(!control))}
          />
        </View>
        <Link href="/dashboard?section=settings" asChild>
          <Button label="Connect AI apps" icon="dashboard" leading />
        </Link>
      </View>

      <View style={ui.divider} />

      <View style={ui.section}>
        <Text style={ui.heading}>Updates</Text>
        <Text style={ui.note}>{version}</Text>
        <Button
          label={
            isUpdatePending
              ? "Apply update"
              : isUpdateAvailable
                ? "Download update"
                : "Check for updates"
          }
          primary
          disabled={busy || isDevicePreview}
          onPress={() =>
            void run(async () => {
              if (!Updates.isEnabled)
                throw new Error("Updates need the installed DialSonic APK.");
              if (isUpdatePending) {
                const current = JSON.parse(await Agent.status());
                if (current.callActive)
                  throw new Error("Finish the call first.");
                await Updates.reloadAsync();
                return;
              }
              if (isUpdateAvailable) {
                await Updates.fetchUpdateAsync();
                return "Downloaded. Tap Apply update.";
              }
              const result = await Updates.checkForUpdateAsync();
              return result.isAvailable
                ? "Update available. Tap Download update."
                : "You are up to date.";
            })
          }
        />
        <Disclosure
          label="Update details"
          expanded={details}
          onPress={() => setDetails(!details)}
        />
        {details && (
          <Reveal>
            <InfoRow label="Update ID" value={Updates.updateId || "Bundled"} />
            <InfoRow label="Channel" value={Updates.channel || "Preview"} />
            <InfoRow label="Runtime" value={Updates.runtimeVersion || "dev"} />
          </Reveal>
        )}
      </View>

      <View style={{ alignItems: "center", gap: 6, paddingTop: 12 }}>
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL("https://navygeeks.in")}
        >
          <Text style={ui.note}>
            Made by{" "}
            <Text style={{ color: colors.accent, fontFamily: "Allo-SemiBold" }}>
              NavyGeeks
            </Text>{" "}
            · navygeeks.in
          </Text>
        </Pressable>
        <Link href="/legal" asChild>
          <Pressable accessibilityRole="link" hitSlop={8}>
            <Text style={[ui.note, { textDecorationLine: "underline" }]}>
              Privacy policy & terms
            </Text>
          </Pressable>
        </Link>
      </View>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </ReachablePage>
  );
}

// When this OTA was published, e.g. "5 Dec 4:51 pm"; read from the update itself so it never goes stale.
function published(date: Date | null) {
  if (!date) return "unknown";
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getMonth()];
  const hour = date.getHours() % 12 || 12;
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${date.getDate()} ${month} ${hour}:${minute} ${date.getHours() < 12 ? "am" : "pm"}`;
}
