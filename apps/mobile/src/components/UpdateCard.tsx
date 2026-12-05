import React, { useEffect, useState } from "react";
import { ActivityIndicator, Animated, Easing, Text, View } from "react-native";
import * as Updates from "expo-updates";
import { Agent, isDevicePreview } from "../agent";
import { Button, colors, ui } from "../ui";
import { useToast } from "./Toast";
import { useReducedMotion } from "../useReducedMotion";

// One tap: check, download (with progress) and restart into the new version.
// During a call it waits and offers "Restart to update" instead of cutting the call.
export function UpdateCard({ version }: { version: string }) {
  const toast = useToast();
  const reduced = useReducedMotion();
  const { isUpdatePending, isChecking, isDownloading, downloadProgress } = Updates.useUpdates();
  const [phase, setPhase] = useState<"idle" | "current" | "restarting">("idle");
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: isDownloading ? Math.max(0.08, downloadProgress ?? 0) : isUpdatePending ? 1 : 0,
      duration: reduced ? 0 : 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [isDownloading, downloadProgress, isUpdatePending, progress, reduced]);
  useEffect(() => {
    if (phase !== "current") return;
    const timer = setTimeout(() => setPhase("idle"), 2500);
    return () => clearTimeout(timer);
  }, [phase]);

  const restart = async () => {
    if (JSON.parse(await Agent.status()).callActive) {
      toast("Update ready. It installs when you restart after the call.");
      return;
    }
    setPhase("restarting");
    await Updates.reloadAsync();
  };
  const update = async () => {
    try {
      if (!Updates.isEnabled) throw new Error("Updates need the installed DialSonic APK.");
      if (isUpdatePending) return await restart();
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) return setPhase("current");
      await Updates.fetchUpdateAsync();
      await restart();
    } catch (e) {
      setPhase("idle");
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  const working = isChecking || isDownloading || phase === "restarting";
  const label =
    phase === "restarting"
      ? "Restarting…"
      : isDownloading
        ? `Downloading ${Math.round((downloadProgress ?? 0) * 100)}%`
        : isChecking
          ? "Checking…"
          : isUpdatePending
            ? "Restart to update"
            : phase === "current"
              ? "You're up to date ✓"
              : "Check for updates";
  return (
    <View style={[ui.surface, { gap: 14 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={ui.label}>{isUpdatePending ? "New version ready" : "DialSonic"}</Text>
          <Text style={ui.note}>{version}</Text>
        </View>
        {working && <ActivityIndicator color={colors.accent} />}
      </View>
      {(isDownloading || isUpdatePending) && (
        <View style={{ height: 4, borderRadius: 2, backgroundColor: "#201e24", overflow: "hidden" }}>
          <Animated.View
            style={{
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.accent,
              width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
            }}
          />
        </View>
      )}
      <Button
        label={label}
        primary={isUpdatePending || phase === "idle"}
        disabled={working || phase === "current" || isDevicePreview}
        onPress={() => void update()}
      />
    </View>
  );
}
