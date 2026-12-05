import React, { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  Animated,
  AppState,
  Keyboard,
  Linking,
  PermissionsAndroid,
  Text,
  TextInput,
  View,
} from "react-native";
import { Agent, isDevicePreview, runtimePermissions } from "../agent";
import { defaults, useSetup } from "../setup";
import { Button, Disclosure, ui } from "../ui";
import Select from "./Select";
import { AppIcon, type IconName } from "./AppIcon";
import { useReducedMotion } from "../useReducedMotion";
import { BottomSheet, FeedbackSheet } from "./BottomSheet";
import { FocusScrollView } from "./FocusScrollView";
import { PhoneInput, normaliseList } from "./PhoneInput";
import { SETUP_HEADER_HEIGHT, useSetupScroll } from "./SetupScroll";
import { pricingNote } from "../pricing";
const routes = [
  "/setup",
  "/setup/receptionist",
  "/setup/calling",
  "/setup/access",
] as const;
const titles = ["Workspace", "Receptionist", "Calling", "Phone access"];
const choices = (values: string[]) =>
  values.map((value) => ({ label: value, value }));
const hourLabel = (hour: number) =>
  `${hour % 12 || 12}:00 ${hour % 24 < 12 ? "AM" : "PM"}${hour === 24 ? " · next day" : ""}`;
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
  const [opacity] = useState(() => new Animated.Value(0));
  const scrollY = useSetupScroll();
  const reduced = useReducedMotion();
  useFocusEffect(
    useCallback(() => {
      opacity.setValue(reduced ? 1 : 0);
      scrollY.setValue(0);
      const entry = Animated.timing(opacity, {
        toValue: 1,
        duration: reduced ? 0 : 360,
        useNativeDriver: true,
      });
      entry.start();
      return () => entry.stop();
    }, [opacity, reduced, scrollY]),
  );
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [advanced, setAdvanced] = useState(false),
    [reference, setReference] = useState(false);
  const [status, setStatus] = useState<any>({}),
    [granted, setGranted] = useState(false),
    [helper, setHelper] = useState("unpaired");
  const refresh = useCallback(async () => {
    setStatus(JSON.parse(await Agent.status()));
    setHelper(await Agent.helperState().catch(() => "unpaired"));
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
          // Validates now (friendly error); save() stores the +91-normalised lists.
          normaliseList(form.allowlist);
          normaliseList(form.answerOnly);
          await save();
        }
      }
      Keyboard.dismiss();
      if (!reduced)
        await new Promise<void>((resolve) =>
          Animated.timing(opacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: true,
          }).start(() => resolve()),
        );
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
    <View style={{ gap: 6 }} key={key}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={form[key]}
        onChangeText={(value) => set(key, value)}
        style={[
          ui.input,
          options.multiline && { minHeight: 84, textAlignVertical: "top" },
        ]}
        secureTextEntry={options.secret}
        multiline={options.multiline}
        placeholder={options.placeholder}
        placeholderTextColor="#a8949f"
        autoCapitalize={
          key === "email" || key === "geminiKey" || key === "deviceId"
            ? "none"
            : "sentences"
        }
        autoCorrect={
          !options.secret &&
          key !== "email" &&
          key !== "allowlist" &&
          key !== "humanNumber" &&
          key !== "answerOnly" &&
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
    <View style={{ flex: 1 }}>
      <Animated.View style={{ flex: 1, opacity }}>
        <FocusScrollView
          keyboardShouldPersistTaps="handled"
          topInset={SETUP_HEADER_HEIGHT}
          onScroll={(event) =>
            scrollY.setValue(event.nativeEvent.contentOffset.y)
          }
          contentContainerStyle={[
            ui.page,
            ui.centered,
            { paddingTop: SETUP_HEADER_HEIGHT },
          ]}
        >
          <View style={ui.section}>
            <View style={{ alignItems: "center", gap: 8 }}>
              <AppIcon
                name={
                  (["workspace", "phone", "shield", "device"] as IconName[])[
                    step
                  ]
                }
                size={44}
              />
              <Text accessibilityRole="header" style={ui.title}>
                {titles[step]}
              </Text>
              {isDevicePreview && (
                <Text
                  accessibilityLabel="UI preview. Calls and saving are disabled."
                  style={ui.note}
                >
                  Preview
                </Text>
              )}
            </View>
          </View>
          {!!error && <Text style={ui.message}>{error}</Text>}
          {!ready ? (
            <Text style={ui.body}>Loading setup…</Text>
          ) : (
            <View style={ui.section}>
              {step === 0 && (
                <>
                  {field("email", "Email")}
                  {field("password", "Password", {
                    secret: true,
                    placeholder: savedEmail ? "•••••••• · saved" : "",
                  })}
                  {field("geminiKey", "Gemini API key", {
                    secret: true,
                    placeholder: savedEmail
                      ? "•••••••• · saved"
                      : "Paste your key",
                  })}
                  <Button
                    label="Create workspace ↗"
                    onPress={() =>
                      void Linking.openURL("https://dialsonic.web.app")
                    }
                  />
                </>
              )}
              {step === 1 && (
                <>
                  {field("businessName", "Business name")}
                  {select(
                    "language",
                    "Languages",
                    choices([
                      "English, Hindi and Tamil",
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
                  <Select
                    label="Incoming calls"
                    value={autoAnswer ? "on" : "off"}
                    onChange={(value) => setAutoAnswer(value === "on")}
                    options={[
                      { value: "off", label: "Answer manually" },
                      { value: "on", label: "Auto-answer after audio test" },
                    ]}
                  />
                  <Disclosure
                    label="Instructions"
                    expanded={reference}
                    onPress={() => setReference(!reference)}
                  />
                  <BottomSheet
                    visible={reference}
                    title="Instructions"
                    onClose={() => setReference(false)}
                  >
                    <>
                      {field("receptionistPrompt", "Instructions", {
                        multiline: true,
                      })}
                      {field("knowledge", "Hours, services & FAQs", {
                        multiline: true,
                      })}
                    </>
                  </BottomSheet>
                </>
              )}
              {step === 2 && (
                <>
                  {field("allowlist", "Allowed numbers", {
                    multiline: true,
                    placeholder: "9884116525, 9876543210",
                  })}
                  <Text style={ui.note}>
                    10-digit numbers get +91 · comma-separated · blank blocks
                    outgoing calls
                  </Text>
                  <PhoneInput
                    label="Your number for handoffs"
                    value={form.humanNumber}
                    onChange={(v) => set("humanNumber", v)}
                  />
                  {select(
                    "dailyLimit",
                    "Daily limit",
                    [5, 10, 25, 50, 100].map((value) => ({
                      value: String(value),
                      label: `${value} calls`,
                    })),
                  )}
                  <View style={{ flexDirection: "row", gap: 14 }}>
                    <View style={{ flex: 1 }}>
                      {select(
                        "startHour",
                        "Call from",
                        Array.from({ length: 24 }, (_, hour) => ({
                          value: String(hour),
                          label: hourLabel(hour),
                        })),
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      {select(
                        "endHour",
                        "Call until",
                        Array.from({ length: 24 }, (_, hour) => ({
                          value: String(hour + 1),
                          label: hourLabel(hour + 1),
                        })),
                      )}
                    </View>
                  </View>
                  <Disclosure
                    label="Advanced"
                    expanded={advanced}
                    onPress={() => setAdvanced(!advanced)}
                  />
                  <BottomSheet
                    visible={advanced}
                    title="Advanced"
                    onClose={() => setAdvanced(false)}
                  >
                    <>
                      {select(
                        "maxCallSeconds",
                        "Maximum call length",
                        [1, 3, 5, 10].map((value) => ({
                          value: String(value * 60),
                          label: `${value} minutes`,
                        })),
                      )}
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
                        choices([
                          "gemini-4-live",
                          "gemini-3.8-live",
                          "gemini-3.8-live-extended-thinking",
                          "gemini-3.1-flash-live-preview",
                          "gemini-2.5-flash-native-audio-latest",
                        ]),
                      )}
                      <Text style={ui.note}>{pricingNote}</Text>
                      {select(
                        "summaryModel",
                        "Summary model",
                        choices([
                          "gemini-3.8-flash",
                          "gemini-3.5-flash",
                          "gemini-3.1-pro-preview",
                          "gemini-2.5-flash",
                          "gemini-2.5-pro",
                        ]),
                      )}
                      {field("answerOnly", "Only auto-answer these numbers", {
                        multiline: true,
                        placeholder: "Blank answers everyone",
                      })}
                      {field("deviceId", "Device ID")}
                    </>
                  </BottomSheet>
                </>
              )}
              {step === 3 && (
                <>
                  <View style={ui.accessRow}>
                    <Text style={[ui.label, { flex: 1 }]}>Permissions</Text>
                    <Button
                      label={granted ? "Granted" : "Allow"}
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
                  <View style={ui.accessRow}>
                    <Text style={[ui.label, { flex: 1 }]}>
                      Default phone app
                    </Text>
                    <Button
                      label={status.defaultDialer ? "Selected" : "Choose"}
                      disabled={busy || status.defaultDialer || isDevicePreview}
                      onPress={() =>
                        void run(async () => {
                          await Agent.requestDialer();
                        })
                      }
                    />
                  </View>
                  <View style={ui.accessRow}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={ui.label}>Battery</Text>
                      {!status.batteryUnrestricted && (
                        <Text style={ui.note}>Choose Unrestricted</Text>
                      )}
                    </View>
                    <Button
                      label={
                        status.batteryUnrestricted ? "Unrestricted" : "Open"
                      }
                      disabled={busy || isDevicePreview}
                      onPress={() =>
                        void run(async () => {
                          await Agent.batterySettings();
                        })
                      }
                    />
                  </View>
                  <View style={ui.accessRow}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={ui.label}>Call audio</Text>
                      {helper !== "ready" && (
                        <Text style={ui.note}>
                          Developer options → Wireless debugging → Pair with
                          code, then type it in the notification
                        </Text>
                      )}
                    </View>
                    <Button
                      label={helper === "ready" ? "Paired" : "Pair"}
                      disabled={busy || helper === "ready" || isDevicePreview}
                      onPress={() =>
                        void run(async () => {
                          await Agent.startPairing();
                        })
                      }
                    />
                  </View>
                </>
              )}
            </View>
          )}
        </FocusScrollView>
      </Animated.View>
      <View
        style={{
          width: "100%",
          maxWidth: 440,
          alignSelf: "center",
          paddingHorizontal: 24,
          paddingTop: 10,
          paddingBottom: 12,
          flexDirection: "row",
          gap: 12,
        }}
      >
        <View style={{ flex: 1 }}>
          <Button
            label={
              busy
                ? "Please wait…"
                : step === 2
                  ? "Save & continue"
                  : step === 3
                    ? "Done"
                    : "Continue"
            }
            primary
            disabled={!ready || busy}
            onPress={next}
          />
        </View>
      </View>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </View>
  );
}
