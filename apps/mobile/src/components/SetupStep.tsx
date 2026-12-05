import React, { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  AppState,
  KeyboardAvoidingView,
  Linking,
  PermissionsAndroid,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Agent, isDevicePreview, runtimePermissions } from "../agent";
import { defaults, useSetup } from "../setup";
import { Button, colors, ui } from "../ui";
import Select from "./Select";
const routes = [
  "/setup",
  "/setup/receptionist",
  "/setup/calling",
  "/setup/access",
] as const;
const titles = [
  "Your workspace",
  "Your receptionist",
  "Calling rules",
  "Allow phone access",
];
const hints = [
  "Use the account from your dashboard.",
  "Tell the agent who it’s answering for.",
  "Choose when and whom it can call.",
  "A few Android settings, then you’re done.",
];
const choices = (values: string[]) =>
  values.map((value) => ({ label: value, value }));
export function SetupStep({ step }: { step: number }) {
  const {
    form,
    set,
    autoAnswer,
    setAutoAnswer,
    ready,
    savedEmail,
    save,
    error,
  } = useSetup();
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [advanced, setAdvanced] = useState(false),
    [reference, setReference] = useState(false);
  const [status, setStatus] = useState<any>({}),
    [granted, setGranted] = useState(false);
  const refresh = useCallback(async () => {
    setStatus(JSON.parse(await Agent.status()));
    setGranted(
      (
        await Promise.all(
          runtimePermissions.map((item) =>
            PermissionsAndroid.check(item.permission),
          ),
        )
      ).every(Boolean),
    );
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
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const next = () =>
    void run(async () => {
      if (!isDevicePreview) {
        if (step === 0) {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
            throw new Error("Enter your workspace email.");
          if (
            (!savedEmail || form.email.trim() !== savedEmail) &&
            !form.password
          )
            throw new Error("Enter your workspace password.");
          if (!savedEmail && !form.geminiKey.trim())
            throw new Error("Enter a Gemini API key.");
        }
        if (step === 1 && !form.businessName.trim())
          throw new Error("Enter a business or owner name.");
        if (step === 2) {
          if (Number(form.startHour) >= Number(form.endHour))
            throw new Error("End time must be after start time.");
          if (
            form.allowlist
              .split(",")
              .filter((value) => value.trim())
              .some((value) => !/^\+[1-9][0-9]{7,14}$/.test(value.trim()))
          )
            throw new Error(
              "Use full numbers such as +91 9884116525, without spaces.",
            );
          await save();
        }
      }
      if (step < 3) router.push(routes[step + 1]);
      else router.dismissTo("/");
    });
  const field = (
    key: keyof typeof defaults,
    label: string,
    options: {
      secret?: boolean;
      multiline?: boolean;
      placeholder?: string;
    } = {},
  ) => (
    <View style={{ gap: 8 }} key={key}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={form[key]}
        onChangeText={(value) => set(key, value)}
        style={[
          ui.input,
          options.multiline && { minHeight: 100, textAlignVertical: "top" },
        ]}
        secureTextEntry={options.secret}
        multiline={options.multiline}
        placeholder={options.placeholder}
        placeholderTextColor="#8a9f90"
        autoCapitalize={
          key === "email" || key === "geminiKey" || key === "deviceId"
            ? "none"
            : "sentences"
        }
        autoCorrect={
          !options.secret &&
          key !== "email" &&
          key !== "allowlist" &&
          key !== "deviceId"
        }
        keyboardType={key === "email" ? "email-address" : "default"}
        autoComplete={
          key === "email" ? "email" : options.secret ? "off" : undefined
        }
      />
    </View>
  );
  const select = (
    key: keyof typeof defaults,
    label: string,
    options: { label: string; value: string }[],
  ) => (
    <Select
      label={label}
      value={form[key]}
      options={options}
      onChange={(value) => set(key, value)}
    />
  );
  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[ui.page, { flexGrow: 1 }]}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
            }}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => (step ? router.back() : router.dismissTo("/"))}
              style={{ minWidth: 48, paddingVertical: 12 }}
            >
              <Text style={ui.body}>{step ? "← Back" : "Close"}</Text>
            </Pressable>
            <View
              accessibilityLabel={`Setup step ${step + 1} of 4`}
              style={{ flexDirection: "row", gap: 7 }}
            >
              {routes.map((route, index) => (
                <View
                  key={route}
                  style={{
                    width: index === step ? 23 : 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor:
                      index <= step ? colors.accent : colors.border,
                  }}
                />
              ))}
            </View>
            <Text style={ui.note}>{step + 1} / 4</Text>
          </View>
          <View style={ui.section}>
            <Text accessibilityRole="header" style={ui.title}>
              {titles[step]}
            </Text>
            <Text style={ui.body}>{hints[step]}</Text>
          </View>
          {isDevicePreview && (
            <Text style={ui.note}>
              UI preview · no credentials needed, no calls or settings saved.
            </Text>
          )}
          {!!error && <Text style={ui.message}>{error}</Text>}
          {!ready ? (
            <Text style={ui.body}>Loading setup…</Text>
          ) : (
            <View style={[ui.section, { flex: 1 }]}>
              {step === 0 && (
                <>
                  {field("email", "Workspace email")}
                  {field("password", "Password", {
                    secret: true,
                    placeholder: savedEmail
                      ? "Saved · leave blank to keep"
                      : "Workspace password",
                  })}
                  {field("geminiKey", "Gemini API key", {
                    secret: true,
                    placeholder: savedEmail
                      ? "Saved · leave blank to keep"
                      : "Paste your key",
                  })}
                  <Text style={ui.note}>
                    Credentials are encrypted on this phone.
                  </Text>
                  <Button
                    label="Open dashboard to create a workspace ↗"
                    onPress={() =>
                      void Linking.openURL("https://linekeeper.web.app")
                    }
                  />
                </>
              )}
              {step === 1 && (
                <>
                  {field("businessName", "Business or owner name")}
                  {select(
                    "language",
                    "Languages",
                    choices([
                      "English and Tamil",
                      "Tamil",
                      "English",
                      "Hindi",
                      "English and Hindi",
                      "Malayalam",
                      "Telugu",
                      "Kannada",
                    ]),
                  )}
                  {field("receptionistPrompt", "How should it answer?", {
                    multiline: true,
                  })}
                  <Button
                    label={
                      reference
                        ? "Hide business reference −"
                        : "Add hours, services or FAQs +"
                    }
                    onPress={() => setReference(!reference)}
                  />
                  {reference &&
                    field("knowledge", "Business reference", {
                      multiline: true,
                    })}
                  <Select
                    label="Incoming calls"
                    value={autoAnswer ? "on" : "off"}
                    onChange={(value) => setAutoAnswer(value === "on")}
                    options={[
                      { value: "off", label: "Answer manually" },
                      { value: "on", label: "Auto-answer after audio test" },
                    ]}
                  />
                </>
              )}
              {step === 2 && (
                <>
                  {field("allowlist", "Allowed outgoing numbers", {
                    multiline: true,
                    placeholder: "+919884116525",
                  })}
                  <Text style={ui.note}>
                    Full international numbers, separated by commas. Empty means
                    no outgoing calls.
                  </Text>
                  {select(
                    "dailyLimit",
                    "Daily outgoing limit",
                    [5, 10, 25, 50, 100].map((value) => ({
                      value: String(value),
                      label: `${value} calls`,
                    })),
                  )}
                  {select(
                    "maxCallSeconds",
                    "Maximum call length",
                    [1, 3, 5, 10].map((value) => ({
                      value: String(value * 60),
                      label: `${value} minutes`,
                    })),
                  )}
                  <View style={{ flexDirection: "row", gap: 14 }}>
                    <View style={{ flex: 1 }}>
                      {select(
                        "startHour",
                        "Call from",
                        Array.from({ length: 24 }, (_, hour) => ({
                          value: String(hour),
                          label: `${String(hour).padStart(2, "0")}:00`,
                        })),
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      {select(
                        "endHour",
                        "Call until",
                        Array.from({ length: 24 }, (_, hour) => ({
                          value: String(hour + 1),
                          label: `${String(hour + 1).padStart(2, "0")}:00`,
                        })),
                      )}
                    </View>
                  </View>
                  <Button
                    label={
                      advanced
                        ? "Hide advanced options −"
                        : "Advanced options +"
                    }
                    onPress={() => setAdvanced(!advanced)}
                  />
                  {advanced && (
                    <>
                      {select("simAccount", "SIM", [
                        { value: "0", label: "First SIM" },
                        { value: "1", label: "Second SIM" },
                      ])}
                      {select(
                        "voice",
                        "Voice",
                        choices([
                          "Zephyr",
                          "Puck",
                          "Kore",
                          "Charon",
                          "Fenrir",
                          "Aoede",
                        ]),
                      )}
                      {select(
                        "liveModel",
                        "Live model",
                        choices(["gemini-3.8-live"]),
                      )}
                      {select(
                        "summaryModel",
                        "Summary model",
                        choices(["gemini-2.5-flash"]),
                      )}
                      {field("deviceId", "Device ID")}
                    </>
                  )}
                </>
              )}
              {step === 3 && (
                <>
                  <View style={ui.surface}>
                    <Text style={ui.heading}>Phone permissions</Text>
                    <Text style={ui.note}>
                      {granted
                        ? "Granted"
                        : "Calls, phone state, microphone and notifications."}
                    </Text>
                    <Button
                      label={
                        granted ? "Review permissions" : "Allow permissions"
                      }
                      disabled={busy || isDevicePreview}
                      onPress={() =>
                        void run(async () => {
                          await PermissionsAndroid.requestMultiple(
                            runtimePermissions.map((item) => item.permission),
                          );
                        })
                      }
                    />
                  </View>
                  <View style={ui.surface}>
                    <Text style={ui.heading}>Default phone app</Text>
                    <Text style={ui.note}>
                      {status.defaultDialer
                        ? "Linekeeper is selected."
                        : "Choose Linekeeper in the next screen."}
                    </Text>
                    <Button
                      label={
                        status.defaultDialer ? "Selected" : "Choose Linekeeper"
                      }
                      disabled={busy || status.defaultDialer || isDevicePreview}
                      onPress={() =>
                        void run(async () => {
                          await Agent.requestDialer();
                        })
                      }
                    />
                  </View>
                  <View style={ui.surface}>
                    <Text style={ui.heading}>Background access</Text>
                    <Text style={ui.note}>
                      {status.batteryUnrestricted
                        ? "Unrestricted"
                        : "Choose Unrestricted to keep the agent available."}
                    </Text>
                    <Button
                      label="Open battery settings"
                      disabled={busy || isDevicePreview}
                      onPress={() =>
                        void run(async () => {
                          await Agent.batterySettings();
                        })
                      }
                    />
                  </View>
                  <Text style={ui.note}>
                    Test SIM audio before unattended calls. Full-screen call
                    access and updates are in Settings.
                  </Text>
                </>
              )}
            </View>
          )}
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={ui.message}>
              {message}
            </Text>
          )}
          <Button
            label={
              busy
                ? "Please wait…"
                : step === 2
                  ? "Save & continue"
                  : step === 3
                    ? "Finish setup"
                    : "Continue →"
            }
            primary
            disabled={!ready || busy}
            onPress={next}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
