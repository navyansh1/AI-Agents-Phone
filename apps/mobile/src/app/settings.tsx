import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import {
  AppState,
  Linking,
  PermissionsAndroid,
  ScrollView,
  Text,
  View,
} from "react-native";
import * as Application from "expo-application";
import * as Updates from "expo-updates";
import Constants from "expo-constants";
import { Agent, isDevicePreview, runtimePermissions } from "../agent";
import { release } from "../release";
import { Button, InfoRow, ui } from "../ui";
export default function SettingsScreen() {
  const [grants, setGrants] = useState<Record<string, boolean>>({}),
    [status, setStatus] = useState<any>({}),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [details, setDetails] = useState(false),
    [accessDetails, setAccessDetails] = useState(false);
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
      setMessage((await fn()) || "Return here when you’re done.");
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
    primary = false,
  ) => (
    <Button
      label={label}
      onPress={() => void run(fn)}
      disabled={busy || disabled || isDevicePreview}
      primary={primary}
    />
  );
  return (
    <ScrollView contentContainerStyle={ui.page}>
      {isDevicePreview && (
        <Text style={ui.note}>
          UI preview · device controls need the Linekeeper APK.
        </Text>
      )}
      <View style={ui.section}>
        <Text style={ui.heading}>App & updates</Text>
        <View>
          <InfoRow
            label="Version"
            value={
              Application.nativeApplicationVersion && !isDevicePreview
                ? Application.nativeApplicationVersion
                : Constants.expoConfig?.version || "Development"
            }
          />
          <InfoRow
            label="Build"
            value={
              isDevicePreview
                ? "Expo Go preview"
                : Application.nativeBuildVersion || "Development"
            }
          />
          <InfoRow
            label="OTA"
            value={
              Updates.isEnabled
                ? Updates.isEmbeddedLaunch
                  ? "0 · bundled"
                  : String(release.otaSequence)
                : "Preview"
            }
          />
        </View>
        {button(
          isUpdatePending
            ? "Update downloaded"
            : isUpdateAvailable
              ? "Download update"
              : "Check for updates",
          async () => {
            if (!Updates.isEnabled)
              throw new Error("Updates need the installed Linekeeper APK.");
            if (isUpdateAvailable) {
              await Updates.fetchUpdateAsync();
              return "Downloaded. Stop the agent before applying.";
            }
            const result = await Updates.checkForUpdateAsync();
            return result.isAvailable
              ? "Update available. Tap Download update."
              : "You are up to date.";
          },
          isUpdatePending,
          true,
        )}
        {isUpdatePending &&
          button("Apply update", async () => {
            const current = JSON.parse(await Agent.status());
            if (current.callActive || current.service)
              throw new Error("Finish the call and stop the agent first.");
            await Updates.reloadAsync();
          })}
        <Text style={ui.note}>
          Applying updates is blocked during calls or while the agent runs.
        </Text>
        <Button
          label={details ? "Hide update details −" : "Update details +"}
          onPress={() => setDetails(!details)}
        />
        {details && (
          <View style={ui.section}>
            <InfoRow label="Release" value={release.label} />
            <InfoRow
              label="Update ID"
              value={Updates.updateId || "Bundled / preview"}
            />
            <InfoRow label="Channel" value={Updates.channel || "Preview"} />
            <InfoRow
              label="Runtime"
              value={Updates.runtimeVersion || "Development"}
            />
            <InfoRow
              label="Created"
              value={Updates.createdAt?.toLocaleString() || "Bundled with APK"}
            />
          </View>
        )}
      </View>
      <View style={ui.divider} />
      <View style={ui.section}>
        <Text style={ui.heading}>Permissions</Text>
        <View>
          {runtimePermissions.map((item) => (
            <InfoRow
              key={item.permission}
              label={item.label}
              value={
                grants[item.permission] && !isDevicePreview
                  ? "Granted"
                  : "Needed"
              }
            />
          ))}
        </View>
        {button("Allow required permissions", async () => {
          const results = await PermissionsAndroid.requestMultiple(
            runtimePermissions.map((item) => item.permission),
          );
          return Object.values(results).every(
            (value) => value === PermissionsAndroid.RESULTS.GRANTED,
          )
            ? "Permissions granted."
            : "Some permissions are missing. Review app settings.";
        })}
        {button("Open app settings", async () => {
          await Linking.openSettings();
        })}
      </View>
      <View style={ui.divider} />
      <View style={ui.section}>
        <Text style={ui.heading}>Calling & background</Text>
        <InfoRow
          label="Default phone app"
          value={status.defaultDialer ? "Linekeeper" : "Needed"}
        />
        {!status.defaultDialer &&
          button("Choose Linekeeper", async () => {
            await Agent.requestDialer();
          })}
        <InfoRow
          label="Full-screen calls"
          value={status.fullScreenIntent ? "Allowed" : "Needed"}
        />
        {button("Full-screen call settings", async () => {
          await Agent.fullScreenSettings();
        })}
        <InfoRow
          label="Notifications"
          value={status.notifications ? "Allowed" : "Needed"}
        />
        {!status.notifications &&
          button("Notification settings", async () => {
            await Agent.notificationSettings();
          })}
        <InfoRow
          label="Battery access"
          value={
            status.batteryUnrestricted ? "Unrestricted" : "Review settings"
          }
        />
        {button("Battery settings", async () => {
          await Agent.batterySettings();
        })}
        <Button
          label={accessDetails ? "Hide setup notes −" : "Setup notes +"}
          onPress={() => setAccessDetails(!accessDetails)}
        />
        {accessDetails && (
          <View style={ui.section}>
            <Text style={ui.note}>
              On Samsung, add Linekeeper to Never sleeping apps. After reboot,
              reopen the app and restart the ADB audio helper.
            </Text>
            <Text style={ui.note}>
              {runtimePermissions
                .map((item) => `${item.label}: ${item.reason}`)
                .join("\n\n")}
            </Text>
            <Text style={ui.note}>
              Network, phone-call foreground service, wake lock, audio routing
              and reboot reminder permissions are declared in the APK. Native
              changes require a new APK.
            </Text>
          </View>
        )}
      </View>
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={ui.message}>
          {message}
        </Text>
      )}
    </ScrollView>
  );
}
