import React, { useEffect, useState } from "react";
import { Link } from "expo-router";
import {
  Alert,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Agent } from "./src/agent";
import firebase from "../../config/firebase.json";
import androidFirebase from "../../config/android-firebase.json";
const defaults = {
  deviceId: "samsung-desk",
  email: "",
  password: "",
  geminiKey: "",
  businessName: "My business",
  language: "English and Tamil",
  voice: "Zephyr",
  liveModel: "gemini-3.8-live",
  summaryModel: "gemini-2.5-flash",
  allowlist: "",
  knowledge: "",
  receptionistPrompt:
    "Greet the caller, answer using the reference, take a message and ask when to call back.",
  dailyLimit: "10",
  maxCallSeconds: "300",
  startHour: "9",
  endHour: "20",
  simAccount: "0",
};
export default function App() {
  const [form, setForm] = useState(defaults),
    [autoAnswer, setAutoAnswer] = useState(false),
    [status, setStatus] = useState<any>({}),
    [message, setMessage] = useState(""),
    [testNumber, setTestNumber] = useState(""),
    [heardCaller, setHeardCaller] = useState(false),
    [heardAI, setHeardAI] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    try {
      const result = await fn();
      setMessage(typeof result === "string" ? result : "Done");
    } catch (e) {
      setMessage(String(e));
    }
  };
  useEffect(() => {
    Agent?.settings()
      .then((value: string) => {
        const saved = JSON.parse(value);
        setForm(
          (old) =>
            Object.fromEntries(
              Object.entries(old).map(([k, v]) => [
                k,
                saved[k] === undefined ? v : String(saved[k]),
              ]),
            ) as typeof defaults,
        );
        setAutoAnswer(Boolean(saved.autoAnswer));
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    const timer = setInterval(
      () =>
        Agent?.status()
          .then((s: string) => setStatus(JSON.parse(s)))
          .catch(() => {}),
      2000,
    );
    return () => clearInterval(timer);
  }, []);
  const field = (
    key: keyof typeof defaults,
    label: string,
    secret = false,
    multiline = false,
  ) => (
    <View key={key} style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        style={[
          s.input,
          multiline && { height: 100, textAlignVertical: "top" },
        ]}
        value={form[key]}
        onChangeText={(v) => setForm({ ...form, [key]: v })}
        autoCapitalize="none"
        secureTextEntry={secret}
        multiline={multiline}
      />
    </View>
  );
  const button = (label: string, fn: () => void, danger = false) => (
    <Pressable
      accessibilityRole="button"
      style={[s.button, danger && { backgroundColor: "#743c36" }]}
      onPress={fn}
    >
      <Text style={s.buttonText}>{label}</Text>
    </Pressable>
  );
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView
        contentContainerStyle={s.page}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={s.eyebrow}>LINEKEEPER / DEVICE CONSOLE</Text>
        <Link href="/settings" style={s.settingsLink}>
          Settings · Permissions · Updates →
        </Link>
        <Text style={s.title}>A phone with{`\n`}a purpose.</Text>
        <Text style={s.subtitle}>
          {status.model || "Android phone agent"} · SIM + internet + power
        </Text>
        <View style={s.card}>
          <Text style={s.heading}>
            {status.service ? "Agent running" : "Agent stopped"}
          </Text>
          <Text style={s.body}>
            {status.message || "Configure the device to get started."}
          </Text>
          <Text style={s.note}>{message}</Text>
        </View>
        <Text style={s.heading}>1. Connect your workspace</Text>
        <Text style={s.body}>
          Use the same email account you create on the dashboard. Your Gemini
          key and password are encrypted with Android Keystore. They stay on
          this phone.
        </Text>
        {field("email", "Workspace email")}
        {field("password", "Workspace password", true)}
        {field("geminiKey", "Gemini API key", true)}
        {field("deviceId", "Device ID")}
        {field("businessName", "Business / owner name")}
        <Text style={s.heading}>2. Give the agent a brief</Text>
        {field("language", "Languages")}
        {field("liveModel", "Gemini Live model ID")}
        {field("summaryModel", "Summary model ID")}
        {field("voice", "Voice")}
        {field(
          "knowledge",
          "Business reference: hours, services, FAQs",
          false,
          true,
        )}
        {field("receptionistPrompt", "Receptionist instructions", false, true)}
        {field("allowlist", "Allowed outgoing numbers, comma separated (+91…)")}
        {field("simAccount", "SIM account index (0 = first, 1 = second)")}
        {field("dailyLimit", "Daily outgoing limit")}
        {field("maxCallSeconds", "Maximum call length in seconds")}
        {field("startHour", "Outgoing calls allowed from hour (0–23)")}
        {field("endHour", "Outgoing calls allowed until hour (1–24)")}
        <View style={s.row}>
          <Text style={[s.body, { flex: 1 }]}>
            Auto-answer incoming calls after qualification
          </Text>
          <Switch value={autoAnswer} onValueChange={setAutoAnswer} />
        </View>
        {button("Save configuration", () =>
          run(async () => {
            const response = await fetch(
              `https://${firebase.projectId}.web.app/firebase-config.json`,
              { cache: "no-store" },
            );
            if (!response.ok)
              throw new Error(
                "Unable to load workspace configuration. Check internet and retry.",
              );
            const runtimeFirebase = await response.json();
            if (
              !runtimeFirebase.apiKey ||
              runtimeFirebase.projectId !== firebase.projectId
            )
              throw new Error("Workspace configuration is invalid.");
            return Agent.configure(
              JSON.stringify({
                ...form,
                dailyLimit: Number(form.dailyLimit),
                maxCallSeconds: Number(form.maxCallSeconds),
                startHour: Number(form.startHour),
                endHour: Number(form.endHour),
                simAccount: Number(form.simAccount),
                autoAnswer,
                firebase: { ...runtimeFirebase, ...androidFirebase },
              }),
            );
          }),
        )}
        <Text style={s.heading}>3. Prepare Android</Text>
        {button("Grant phone and notification permissions", () =>
          run(async () =>
            PermissionsAndroid.requestMultiple([
              PermissionsAndroid.PERMISSIONS.CALL_PHONE,
              PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
              PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
              ...(Number(Platform.Version) >= 33
                ? [PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS]
                : []),
            ]),
          ),
        )}
        {button(
          status.defaultDialer
            ? "Default phone app is set"
            : "Set as default phone app",
          () => run(() => Agent.requestDialer()),
        )}
        {button("Open battery optimization settings", () =>
          run(() => Agent.batterySettings()),
        )}
        <Text style={s.note}>
          Set this app to Unrestricted. On Samsung, also add it to Never
          sleeping apps. After reboot or force-stop, reopen the app and restart
          the ADB helper.
        </Text>
        <View style={s.row}>
          {button("Start agent", () => run(() => Agent.start()))}
          {button("Stop agent", () => run(() => Agent.stop()), true)}
        </View>
        <Text style={s.heading}>4. Qualify SIM audio</Text>
        <Text style={s.body}>
          On your computer run npm run bridge after installing this APK and
          saving configuration. The helper uses ADB shell privileges; it is not
          a root installation.
        </Text>
        {button("Check ADB audio helper", () => run(() => Agent.probe()))}
        <TextInput
          accessibilityLabel="Test call number"
          style={s.input}
          placeholder="Test number (+91…)"
          placeholderTextColor="#80968b"
          value={testNumber}
          onChangeText={setTestNumber}
        />
        {button("Place a qualification call", () =>
          Alert.alert(
            "Place a real SIM call?",
            `Call ${testNumber}? Use a consenting tester. Carrier charges may apply.`,
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Call",
                onPress: () => run(() => Agent.placeProbeCall(testNumber)),
              },
            ],
          ),
        )}
        <View style={s.row}>
          <Switch value={heardCaller} onValueChange={setHeardCaller} />
          <Text style={s.body}>
            Transcript captured the remote tester’s words
          </Text>
        </View>
        <View style={s.row}>
          <Switch value={heardAI} onValueChange={setHeardAI} />
          <Text style={s.body}>Remote tester clearly heard the AI voice</Text>
        </View>
        {button("Confirm both audio directions passed", () =>
          run(() => Agent.qualify(heardCaller, heardAI)),
        )}
        <Text style={s.note}>
          A reachable helper is not proof of call audio. Confirm both directions
          on an actual call. Qualification is invalidated by an OS update.
          Personal SIM promotional robocalling needs a different
          operator-approved commercial setup.
        </Text>
        <Text
          style={s.footer}
          onPress={() =>
            Linking.openURL(`https://${firebase.projectId}.web.app`)
          }
        >
          Open dashboard
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "transparent" },
  settingsLink: { color: "#d5edb3", fontSize: 15, paddingVertical: 8 },
  page: { padding: 24, paddingTop: 50, paddingBottom: 70, gap: 16 },
  eyebrow: { fontSize: 12, letterSpacing: 2, color: "#adc5b7" },
  title: { fontSize: 42, fontWeight: "700", color: "#f3f6ef", lineHeight: 46 },
  subtitle: { fontSize: 16, color: "#abc0b2" },
  heading: { fontSize: 23, color: "#eef5eb", fontWeight: "600", marginTop: 14 },
  body: { fontSize: 16, lineHeight: 24, color: "#bdd0c3" },
  card: { padding: 20, borderRadius: 18, backgroundColor: "#1b3026" },
  field: { gap: 8 },
  label: { fontSize: 14, color: "#c3d5c7" },
  input: {
    borderWidth: 1,
    borderColor: "#395246",
    borderRadius: 10,
    padding: 14,
    color: "#f5f8f2",
    fontSize: 16,
    backgroundColor: "#18281f",
  },
  button: {
    backgroundColor: "#d5edb3",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    flexShrink: 1,
  },
  buttonText: { fontSize: 15, fontWeight: "700", color: "#15251b" },
  note: { fontSize: 14, lineHeight: 21, color: "#a9bcac" },
  row: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    flexWrap: "wrap",
  },
  footer: { color: "#d5edb3", fontSize: 17, textAlign: "center", padding: 20 },
});
