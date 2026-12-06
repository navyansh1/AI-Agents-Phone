import React, { useCallback, useEffect, useState } from "react";
import RAnimated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { router, useFocusEffect } from "expo-router";
import {
  Animated,
  AppState,
  Keyboard,
  Linking,
  PermissionsAndroid,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Agent, isDevicePreview, runtimePermissions } from "../agent";
import { plainError, refreshAccount, useAccount } from "../account";
import { checkGeminiKey, defaults, useSetup } from "../setup";
import { Button, Collapse, colors, radius, ui } from "../ui";
import { Chip } from "../motion";
import { AppIcon, type IconName } from "./AppIcon";
import { useReducedMotion } from "../useReducedMotion";
import { BottomSheet, FeedbackSheet } from "./BottomSheet";
import { FocusScrollView } from "./FocusScrollView";
import { Illustration, type IllustrationKind } from "./Illustration";
import { PhoneInput } from "./PhoneInput";
import { SETUP_HEADER_HEIGHT, useSetupScroll } from "./SetupScroll";
import { useToast } from "./Toast";
import { syncPrompts } from "../prompts";

const routes = ["/setup", "/setup/key", "/setup/receptionist", "/setup/access"] as const;
const icons: IconName[] = ["workspace", "settings", "phone", "shield"];
const languages = ["English", "Hindi", "Tamil", "Malayalam", "Telugu", "Kannada", "Bengali", "Marathi", "Gujarati", "Punjabi", "Urdu", "Odia"];
/** "English, Hindi and Tamil" ⇄ ["English", "Hindi", "Tamil"] */
const parseLanguages = (text: string) => languages.filter((l) => text.includes(l));
const joinLanguages = (list: string[]) =>
  list.length < 2 ? list[0] || "English" : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
const guestPoints = [
  "No dashboard on other devices",
  "No AI apps (Claude, ChatGPT, Grok)",
  "Calls and settings stay on this phone",
  "Create an account later in Settings",
];

type Task = { kind: IllustrationKind; title: string; action: string; done: boolean; run: () => Promise<void> };

export function SetupStep({ step }: { step: number }) {
  const { form, set, autoAnswer, setAutoAnswer, ready, save, error } = useSetup();
  const account = useAccount();
  const toast = useToast();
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
    [mode, setMode] = useState<"signup" | "signin">("signup"),
    [guestSheet, setGuestSheet] = useState(false),
    [keyOk, setKeyOk] = useState(false),
    [open, setOpen] = useState<number | null>(null),
    [devHelp, setDevHelp] = useState(false);
  const [status, setStatus] = useState<any>({}),
    [granted, setGranted] = useState(false),
    [helper, setHelper] = useState("unpaired");
  const refresh = useCallback(async () => {
    setStatus(JSON.parse(await Agent.status()));
    setHelper(await Agent.helperState().catch(() => "unpaired"));
    setGranted(
      (await Promise.all(runtimePermissions.map((item) => PermissionsAndroid.check(item.permission)))).every(Boolean),
    );
  }, []);
  useFocusEffect(
    useCallback(() => {
      void refresh().catch(() => {});
      // Back from an Android screen (dialer role, battery, pairing): show the new state.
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
      setMessage(plainError(error));
    } finally {
      setBusy(false);
    }
  };
  const leave = async (to?: string) => {
    Keyboard.dismiss();
    if (!reduced)
      await new Promise<void>((resolve) =>
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => resolve()),
      );
    if (to) router.push(to as any);
    else router.dismissTo("/");
  };
  /** After signing in: returning users with name, number and key go straight home. */
  const afterAccount = async () => {
    await refreshAccount();
    const s = JSON.parse(await Agent.status());
    if (form.businessName.trim() && form.humanNumber && s.hasKey) {
      // Log out stopped the agent; signing back in turns it on again.
      if (s.defaultDialer && !s.service) await Agent.start().catch(() => {});
      return leave();
    }
    await leave(routes[1]);
  };
  const submitAccount = () =>
    void run(async () => {
      if (isDevicePreview) return leave(routes[1]);
      if (account.signedIn) return afterAccount();
      if (!validEmail(form.email)) throw new Error("Enter your email.");
      if (form.password.length < 6) throw new Error(mode === "signup" ? "Use a password with at least 6 characters." : "Enter your password.");
      await save();
      await (mode === "signup" ? Agent.signUp : Agent.signIn)(form.email.trim(), form.password);
      set("password", "");
      await afterAccount();
    });
  const continueAsGuest = () => {
    setGuestSheet(false);
    void run(async () => {
      if (!isDevicePreview) {
        await save();
        await Agent.signInAnonymously();
      }
      await afterAccount();
    });
  };
  const verifyKey = async (key: string) => {
    await checkGeminiKey(key);
    setKeyOk(true);
  };
  const submitKey = () =>
    void run(async () => {
      if (!isDevicePreview) {
        const key = form.geminiKey.trim();
        if (key) {
          await verifyKey(key);
          await save();
        } else if (!status.hasKey) throw new Error("Paste your Gemini key.");
      }
      await leave(routes[2]);
    });
  const submitAbout = () =>
    void run(async () => {
      if (!isDevicePreview) {
        if (!form.businessName.trim()) throw new Error(form.ownerType === "business" ? "Enter your business name." : "Enter your name.");
        if (!form.humanNumber) throw new Error("Enter your number.");
        await save();
        // Individual vs business changes how calls open; a running agent gets the new scripts now.
        void syncPrompts();
      }
      await leave(routes[3]);
    });
  const finish = () =>
    void run(async () => {
      // Everything Android needs is in place: start answering straight away.
      if (!isDevicePreview && granted && status.defaultDialer && !status.service) await Agent.start().catch(() => {});
      await leave();
    });

  const tasks: Task[] = [
    {
      kind: "permissions",
      title: "Allow phone access",
      action: "Allow",
      done: granted,
      run: async () => {
        await PermissionsAndroid.requestMultiple(runtimePermissions.map((item) => item.permission));
      },
    },
    { kind: "dialer", title: "Make it your phone app", action: "Choose", done: !!status.defaultDialer, run: () => Agent.requestDialer() },
    {
      kind: "battery",
      title: "Keep it running",
      action: "Open",
      done: !!status.batteryUnrestricted,
      run: () => Agent.batterySettings(),
    },
    {
      kind: "pairing",
      title: "Pair call audio",
      action: "Open Wireless debugging",
      done: helper === "ready",
      run: async () => {
        await Agent.startPairing();
        toast("Tap “Pair device with pairing code”, then type the code in the DialSonic notification.");
      },
    },
    {
      kind: "test",
      title: "Test call",
      action: "Call me",
      done: !!status.qualified,
      run: async () => {
        router.push("/qualification");
      },
    },
  ];
  const firstPending = tasks.findIndex((t) => !t.done);
  const expanded = open ?? (firstPending < 0 ? null : firstPending);
  const allDone = firstPending < 0;

  const field = (
    key: keyof typeof defaults,
    label: string,
    options: { secret?: boolean; placeholder?: string; email?: boolean } = {},
  ) => (
    <View style={{ gap: 6 }} key={key}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={form[key]}
        onChangeText={(value) => set(key, value)}
        style={ui.input}
        secureTextEntry={options.secret}
        placeholder={options.placeholder}
        placeholderTextColor="#a8949f"
        autoCapitalize={options.email || options.secret ? "none" : "words"}
        autoCorrect={false}
        keyboardType={options.email ? "email-address" : "default"}
        autoComplete={options.email ? "email" : options.secret ? (mode === "signup" ? "new-password" : "current-password") : undefined}
      />
    </View>
  );

  const titles = [
    account.signedIn && step === 0 ? "Account" : mode === "signup" ? "Create account" : "Sign in",
    "Gemini key",
    "About you",
    "Phone setup",
  ];
  const primary = [
    { label: account.signedIn ? "Continue" : mode === "signup" ? "Create account" : "Sign in", onPress: submitAccount },
    { label: "Continue", onPress: submitKey },
    { label: "Continue", onPress: submitAbout },
    { label: allDone ? "Done" : "Do this later", onPress: finish },
  ][step];

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={{ flex: 1, opacity }}>
        <FocusScrollView
          keyboardShouldPersistTaps="handled"
          topInset={SETUP_HEADER_HEIGHT}
          onScroll={(event) => scrollY.setValue(event.nativeEvent.contentOffset.y)}
          contentContainerStyle={[ui.page, ui.centered, { paddingTop: SETUP_HEADER_HEIGHT }]}
        >
          <View style={{ alignItems: "center", gap: 8 }}>
            <AppIcon name={icons[step]} size={44} />
            <Text accessibilityRole="header" style={ui.title}>
              {titles[step]}
            </Text>
            {isDevicePreview && <Text style={ui.note}>Preview</Text>}
          </View>
          {!!error && <Text style={ui.message}>{error}</Text>}
          {!ready ? (
            <Text style={[ui.body, { textAlign: "center" }]}>Loading…</Text>
          ) : (
            <View style={ui.section}>
              {step === 0 &&
                (account.signedIn ? (
                  <View style={[ui.surface, { alignItems: "center" }]}>
                    <Text style={ui.label}>{account.anonymous ? "Using DialSonic without an account" : account.email}</Text>
                  </View>
                ) : (
                  <>
                    <Segment
                      value={mode}
                      options={[
                        ["signup", "New account"],
                        ["signin", "Sign in"],
                      ]}
                      onChange={(v) => setMode(v as typeof mode)}
                    />
                    {field("email", "Email", { email: true })}
                    {field("password", "Password", { secret: true, placeholder: mode === "signup" ? "6+ characters" : "" })}
                  </>
                ))}
              {step === 1 && (
                <>
                  <Illustration kind="key" />
                  <Button label="Get a free key" soft icon="settings" onPress={() => void Linking.openURL("https://aistudio.google.com/apikey")} />
                  <View style={{ gap: 6 }}>
                    <Text style={ui.label}>Your key</Text>
                    <TextInput
                      accessibilityLabel="Gemini API key"
                      value={form.geminiKey}
                      onChangeText={(v) => {
                        set("geminiKey", v);
                        setKeyOk(false);
                        // Paste from the keyboard; a whole key is checked straight away.
                        if (/^AIza[\w-]{30,}$/.test(v.trim())) void verifyKey(v).catch((e) => setMessage(plainError(e)));
                      }}
                      style={ui.input}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder={status.hasKey ? "Saved ✓" : "Long-press to paste"}
                      placeholderTextColor="#a8949f"
                    />
                    {keyOk && <Text style={[ui.note, { color: "#4ade80" }]}>✓ Key works</Text>}
                  </View>
                </>
              )}
              {step === 2 && (
                <>
                  <Segment
                    value={form.ownerType === "business" ? "business" : "person"}
                    options={[
                      ["person", "Individual"],
                      ["business", "Business"],
                    ]}
                    onChange={(v) => set("ownerType", v)}
                  />
                  {field("businessName", form.ownerType === "business" ? "Business name" : "Your name")}
                  <Text style={[ui.note, { marginTop: -4 }]}>
                    {form.ownerType === "business"
                      ? `Callers hear "Hi, this is ${form.businessName.trim() || "your business"}."`
                      : `Callers hear "Hi, this is ${form.businessName.trim() || "your name"}'s assistant."`}
                  </Text>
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
              {step === 3 &&
                tasks.map((task, i) => (
                  <View key={task.kind} style={[ui.surface, { gap: 0 }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expanded === i, checked: task.done }}
                      onPress={() => setOpen(expanded === i ? -1 : i)}
                      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 32 }}
                    >
                      <View
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 13,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: task.done ? "#4ade8033" : "#ffffff14",
                        }}
                      >
                        <Text style={{ color: task.done ? "#4ade80" : colors.muted, fontFamily: "Allo-SemiBold", fontSize: 13 }}>
                          {task.done ? "✓" : i + 1}
                        </Text>
                      </View>
                      <Text style={[ui.label, { flex: 1, opacity: task.done ? 0.7 : 1 }]}>{task.title}</Text>
                    </Pressable>
                    <Collapse open={expanded === i}>
                      <View style={{ gap: 12, paddingTop: 12 }}>
                        <Illustration kind={task.kind} />
                        {task.kind === "pairing" && (
                          <Text
                            accessibilityRole="button"
                            onPress={() => setDevHelp((v) => !v)}
                            style={[ui.note, { textAlign: "center", textDecorationLine: "underline" }]}
                          >
                            {devHelp
                              ? "Settings → About phone → Software information → tap Build number 7 times. Then come back."
                              : "No Developer options?"}
                          </Text>
                        )}
                        <Button
                          label={task.done ? "Done ✓" : task.action}
                          primary={!task.done}
                          disabled={busy || isDevicePreview || (task.done && task.kind !== "test")}
                          onPress={() => void run(task.run)}
                        />
                      </View>
                    </Collapse>
                  </View>
                ))}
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
          gap: 4,
        }}
      >
        <Button
          label={busy ? "Please wait…" : primary.label}
          primary={step !== 3 || allDone}
          disabled={!ready || busy}
          onPress={primary.onPress}
        />
        {step === 0 && !(account.signedIn) && (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => setGuestSheet(true)} style={{ paddingVertical: 12 }}>
            <Text style={[ui.note, { textAlign: "center", textDecorationLine: "underline" }]}>Continue without an account</Text>
          </Pressable>
        )}
      </View>
      <BottomSheet
        visible={guestSheet}
        title="No account?"
        closeLabel="Go back"
        action={{ label: "Continue without account", onPress: continueAsGuest }}
        onClose={() => setGuestSheet(false)}
      >
        <View style={{ gap: 8 }}>
          {guestPoints.map((point, i) => (
            <View key={point} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Text style={[ui.body, { color: i < 2 ? colors.danger : "#4ade80", width: 14 }]}>{i < 2 ? "✕" : "✓"}</Text>
              <Text style={[ui.body, { color: colors.text, flex: 1 }]}>{point}</Text>
            </View>
          ))}
        </View>
      </BottomSheet>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </View>
  );
}

/** Two-option pill switch (New account · Sign in); one highlight slides between the options. */
function Segment({
  value,
  options,
  onChange,
}: {
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex(([key]) => key === value));
  const slot = width / options.length;
  const x = useSharedValue(0);
  useEffect(() => {
    x.set(reduced ? index * slot : withSpring(index * slot, { damping: 20, stiffness: 220, mass: 0.8 }));
  }, [index, slot, reduced, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      accessibilityRole="tablist"
      style={{ padding: 4, borderRadius: radius.pill, backgroundColor: "#201e24e6", borderWidth: 0.75, borderColor: colors.border }}
    >
      <View style={{ flexDirection: "row" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <RAnimated.View
            pointerEvents="none"
            style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width: slot, borderRadius: radius.pill, backgroundColor: colors.accent }, pill]}
          />
        )}
        {options.map(([key, label]) => {
          const on = key === value;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(key)}
              style={{ flex: 1, paddingVertical: 9, alignItems: "center" }}
            >
              <Text style={[ui.buttonText, on && { color: colors.background }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
