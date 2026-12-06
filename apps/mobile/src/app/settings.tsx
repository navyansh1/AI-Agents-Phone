import React, { useCallback, useState } from "react";
import { Link, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  AppState,
  Linking,
  PermissionsAndroid,
  Pressable,
  Switch,
  Text,
  View,
} from "react-native";
import * as Application from "expo-application";
import * as Updates from "expo-updates";
import Constants from "expo-constants";
import { Agent, isDevicePreview, runtimePermissions } from "../agent";
import { Button, colors, ui } from "../ui";
import type { IconName } from "../components/AppIcon";
import { ReachablePage } from "../components/ReachablePage";
import { ConfirmSheet, FeedbackSheet } from "../components/BottomSheet";
import { useToast } from "../components/Toast";
import { pricingNote } from "../pricing";
import { UpdateCard } from "../components/UpdateCard";
import { AdvancedSettings } from "../components/AdvancedSettings";
import { serverReady } from "../server";
import { FeatureSettings } from "../components/FeatureSettings";
import { CreateAccount } from "../components/CreateAccount";
import { useAccount } from "../account";

type Access = {
  label: string;
  ok: boolean;
  value: string;
  action?: string;
  run?: () => Promise<unknown>;
};

export default function SettingsScreen() {
  const toast = useToast();
  const account = useAccount();
  const [grants, setGrants] = useState<Record<string, boolean>>({}),
    [status, setStatus] = useState<any>({}),
    [helper, setHelper] = useState("unpaired"),
    [control, setControl] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [logout, setLogout] = useState(false);
  // Each group is its own page: /settings lists them, /settings?section=… shows one.
  const { section } = useLocalSearchParams<{ section?: string }>();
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
    <ReachablePage title={section ? titles[section] || "Settings" : "Settings"}>
      {isDevicePreview && (
        <Text style={ui.note}>Preview · device controls disabled</Text>
      )}

      <Group id="access" section={section} label={pending.length ? `Phone access · ${pending.length} needed` : "Phone access · all set"} icon="shield">
        {!pending.length && (
          <View style={ui.infoRow}>
            <Text style={ui.body}>Everything is set</Text>
            <Text accessibilityLabel="Done" style={{ color: "#4ade80", fontSize: 18, fontFamily: "Allo-Bold" }}>✓</Text>
          </View>
        )}
        {pending.length > 0 && items.map((item) =>
          item.ok ? (
            <View key={item.label} style={ui.infoRow}>
              <Text style={ui.body}>{item.label}</Text>
              <Text accessibilityLabel="Done" style={{ color: colors.accent, fontSize: 18, fontFamily: "Allo-Bold" }}>
                ✓
              </Text>
            </View>
          ) : (
            <View key={item.label} style={ui.accessRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ui.label}>{item.label}</Text>
                <Text style={ui.note}>{item.value}</Text>
              </View>
              <Button label={item.action || "Open"} disabled={busy || isDevicePreview} onPress={() => void run(item.run!)} />
            </View>
          ),
        )}
        <Link href="/qualification" asChild>
          <Button label="Test call" icon="phone" leading />
        </Link>
        <Text style={ui.note}>On Samsung, also add DialSonic to Never sleeping apps.</Text>
      </Group>

      <Group id="features" section={section} label="Call features" icon="phone">
        <FeatureSettings />
        <Text style={ui.note}>{pricingNote}. Your SIM plan covers airtime.</Text>
      </Group>

      <Group id="ai" section={section} label="Knowledge & AI apps" icon="workspace">
        <Link href="/knowledge" asChild>
          <Button label="Knowledge base" icon="workspace" leading />
        </Link>
        {account.anonymous ? (
          <Text style={[ui.note, { textAlign: "center" }]}>Create an account to connect AI apps.</Text>
        ) : (
          <Link href="/connect" asChild>
            <Button label="Connect AI apps" icon="dashboard" leading />
          </Link>
        )}
        {serverReady && (
          <Link href="/ask" asChild>
            <Button label="Ask DialSonic" icon="phone" leading />
          </Link>
        )}
        {!account.anonymous && (
        <View style={ui.accessRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={ui.label}>Phone control</Text>
            <Text style={ui.note}>Lets connected AI apps run commands on this phone</Text>
          </View>
          <Switch
            accessibilityLabel="Phone control"
            value={control}
            disabled={busy || isDevicePreview}
            onValueChange={(v) => void run(() => Agent.setPhoneControl(v))}
            trackColor={{ true: "#b9879f", false: "#4a3b48" }}
            thumbColor={control ? colors.accent : "#d9cdd0"}
          />
        </View>
        )}
      </Group>

      <Group id="advanced" section={section} label="Advanced" icon="tasks">
        <AdvancedSettings />
      </Group>

      <Group id="updates" section={section} label="Updates" icon="device">
        <UpdateCard version={version} />
        <Text style={[ui.note, { textAlign: "center" }]}>
          {[(Updates.updateId || "bundled").slice(0, 8), Updates.channel || "preview", (Updates.runtimeVersion || "dev").slice(0, 8)].join(" · ")}
        </Text>
      </Group>

      {!section && account.anonymous && (
        <View style={{ gap: 6 }}>
          <CreateAccount />
          <Text style={[ui.note, { textAlign: "center" }]}>No account yet · data stays on this phone</Text>
        </View>
      )}

      {!section && typeof Agent.signOut === "function" && (
        <Button label="Log out" danger onPress={() => setLogout(true)} />
      )}

      {!section && (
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
      )}
      <ConfirmSheet
        visible={logout}
        title="Log out?"
        message={
          account.anonymous
            ? "You have no account, so this phone's calls, knowledge and settings can't be recovered. Create an account first to keep them."
            : "Calls aren't answered until you sign in again."
        }
        confirmLabel="Log out"
        onClose={() => setLogout(false)}
        onConfirm={() =>
          void Agent.signOut()
            .then(() => router.replace("/"))
            .catch((e: unknown) => toast(e instanceof Error ? e.message : String(e)))
        }
      />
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

const titles: Record<string, string> = { advanced: "Advanced", access: "Phone access", features: "Call features", ai: "Knowledge & AI apps", updates: "Updates" };

/** On /settings a row that opens the section's own page; on that page, the section's controls. */
function Group({ id, section, label, icon, children }: { id: string; section?: string; label: string; icon: IconName; children: React.ReactNode }) {
  if (!section)
    return (
      <Link href={{ pathname: "/section", params: { section: id } }} asChild>
        <Button label={label} icon={icon} leading />
      </Link>
    );
  return section === id ? <View style={{ gap: 12 }}>{children}</View> : null;
}
