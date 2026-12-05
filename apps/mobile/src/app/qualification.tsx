import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Alert, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { Agent, isDevicePreview } from "../agent";
import { Button, colors, ui } from "../ui";
export default function Qualification() {
  const [number, setNumber] = useState(""),
    [heardCaller, setHeardCaller] = useState(false),
    [heardAI, setHeardAI] = useState(false),
    [message, setMessage] = useState(""),
    [status, setStatus] = useState<any>({}),
    [busy, setBusy] = useState(false);
  useFocusEffect(
    useCallback(() => {
      const check = () => {
        void Agent.status()
          .then((value: string) => setStatus(JSON.parse(value)))
          .catch(() => {});
      };
      check();
      const timer = setInterval(check, 2500);
      return () => clearInterval(timer);
    }, []),
  );
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      const result = await fn();
      setMessage(
        typeof result === "string"
          ? result
          : "Requested. Check phone status below.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const confirmation = (
    label: string,
    checked: boolean,
    onChange: (value: boolean) => void,
  ) => (
    <View style={ui.infoRow}>
      <Text style={[ui.body, { flex: 1 }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={checked}
        onValueChange={onChange}
        trackColor={{ true: "#72975b" }}
        thumbColor={checked ? colors.accent : "#c2cec2"}
      />
    </View>
  );
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={ui.page}
    >
      <View style={ui.section}>
        <Text style={ui.title}>Test both directions</Text>
        <Text style={ui.body}>Use another phone with a consenting tester.</Text>
      </View>
      {isDevicePreview && (
        <Text style={ui.note}>UI preview · calls are disabled in Expo Go.</Text>
      )}
      <View style={ui.section}>
        <Text style={ui.heading}>1. Connect audio helper</Text>
        <Text style={ui.note}>
          On your computer, run npm run bridge after saving phone setup. Repeat
          after a reboot or APK update.
        </Text>
        <Button
          label="Check audio helper"
          disabled={busy || isDevicePreview}
          onPress={() => void run(() => Agent.probe())}
        />
      </View>
      <View style={ui.section}>
        <Text style={ui.heading}>2. Make a test call</Text>
        <Text style={ui.note}>
          Start the agent first. The number must be in your outgoing allowlist.
        </Text>
        <TextInput
          accessibilityLabel="Test call number"
          value={number}
          onChangeText={setNumber}
          keyboardType="phone-pad"
          autoCapitalize="none"
          placeholder="+919884116525"
          placeholderTextColor="#8a9f90"
          style={ui.input}
        />
        <Button
          label="Call test number"
          primary
          disabled={
            busy ||
            isDevicePreview ||
            !/^\+[1-9][0-9]{7,14}$/.test(number) ||
            !status.service
          }
          onPress={() =>
            Alert.alert("Place a real SIM call?", `Call ${number}?`, [
              { text: "Cancel", style: "cancel" },
              {
                text: "Call",
                onPress: () => {
                  setHeardAI(false);
                  setHeardCaller(false);
                  void run(() => Agent.placeProbeCall(number));
                },
              },
            ])
          }
        />
        <Text style={ui.note}>{status.message || "Agent stopped"}</Text>
      </View>
      <View style={ui.section}>
        <Text style={ui.heading}>3. Confirm the result</Text>
        {confirmation(
          "Transcript captured the tester’s words",
          heardCaller,
          setHeardCaller,
        )}
        {confirmation("Tester clearly heard the AI voice", heardAI, setHeardAI)}
        <Button
          label="Confirm audio passed"
          disabled={
            busy ||
            isDevicePreview ||
            !heardCaller ||
            !heardAI ||
            Boolean(status.callActive)
          }
          onPress={() => void run(() => Agent.qualify(heardCaller, heardAI))}
        />
        <Text style={ui.note}>
          Confirm only after a real two-way test. Retest after Android updates.
        </Text>
      </View>
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={ui.message}>
          {message}
        </Text>
      )}
    </ScrollView>
  );
}
