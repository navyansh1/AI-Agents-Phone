import React, { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  Animated,
  AppState,
  Keyboard,
  Linking,
  PermissionsAndroid,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Agent, isDevicePreview, runtimePermissions } from "../agent";
import { defaults, useSetup } from "../setup";
import { Button, colors, ui } from "../ui";
import { Chip } from "../motion";
import { AppIcon, type IconName } from "./AppIcon";
import { useReducedMotion } from "../useReducedMotion";
import { FeedbackSheet } from "./BottomSheet";
import { FocusScrollView } from "./FocusScrollView";
import { PhoneInput } from "./PhoneInput";
import { SETUP_HEADER_HEIGHT, useSetupScroll } from "./SetupScroll";
const routes = ["/setup", "/setup/receptionist", "/setup/access"] as const;
const titles = ["Account", "About you", "Phone access"];
const languages = ["English", "Hindi", "Tamil", "Malayalam", "Telugu", "Kannada", "Bengali", "Marathi"];
/** "English, Hindi and Tamil" ⇄ ["English", "Hindi", "Tamil"] */
const parseLanguages = (text: string) => languages.filter((l) => text.includes(l));
const joinLanguages = (list: string[]) =>
  list.length < 2 ? list[0] || "English" : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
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
    [busy, setBusy] = useState(false);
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
          // Signing back in: name and number are still on the phone, so skip the rest of setup.
          if (form.businessName.trim() && form.humanNumber) {
            await save();
            Keyboard.dismiss();
            router.dismissTo("/");
            return;
          }
        }
        if (step === 1) {
          if (!form.businessName.trim()) throw new Error("Enter your name.");
          if (!form.humanNumber) throw new Error("Enter your number.");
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
      if (step < 2) router.push(routes[step + 1]);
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
                  (["workspace", "phone", "shield"] as IconName[])[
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
                  <Text
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL("https://dialsonic.web.app")}
                    style={[ui.note, { textAlign: "center", textDecorationLine: "underline" }]}
                  >
                    New here? Create an account
                  </Text>
                </>
              )}
              {step === 1 && (
                <>
                  {field("businessName", "Your name")}
                  <PhoneInput label="Your number" value={form.humanNumber} onChange={(v) => set("humanNumber", v)} />
                  <Text style={ui.label}>Languages</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {languages.map((l) => {
                      const picked = parseLanguages(form.language);
                      const on = picked.includes(l);
                      return (
                        <Chip
                          key={l}
                          label={on ? `✓ ${l}` : l}
                          on={on}
                          onPress={() => {
                            const next = on ? picked.filter((x) => x !== l) : [...picked, l];
                            set("language", joinLanguages(languages.filter((x) => next.includes(x))));
                          }}
                        />
                      );
                    })}
                  </View>
                  <View style={ui.accessRow}>
                    <Text style={[ui.label, { flex: 1 }]}>DialSonic answers my calls</Text>
                    <Switch
                      accessibilityLabel="DialSonic answers my calls"
                      value={autoAnswer}
                      onValueChange={setAutoAnswer}
                      trackColor={{ true: "#b9879f", false: "#4a3b48" }}
                      thumbColor={autoAnswer ? colors.accent : "#d9cdd0"}
                    />
                  </View>
                </>
              )}
              {step === 2 && (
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
                        <Text style={ui.note}>Pair once in Wireless debugging</Text>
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
            label={busy ? "Please wait…" : step === 2 ? "Done" : "Continue"}
            primary
            disabled={!ready || busy}
            onPress={next}
          />
        </View>
        {step === 2 && (
          <View style={{ flex: 1 }}>
            <Button label="Do this later" disabled={busy} onPress={() => router.dismissTo("/")} />
          </View>
        )}
      </View>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </View>
  );
}
