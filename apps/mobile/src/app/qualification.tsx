import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Switch, Text, TextInput, View } from "react-native";
import { Agent, isDevicePreview } from "../agent";
import { Button, colors, ui } from "../ui";
import { ReachablePage } from "../components/ReachablePage";
import { BottomSheet, FeedbackSheet } from "../components/BottomSheet";
import { useToast } from "../components/Toast";
export default function Qualification() {
  const toast = useToast();
  const [number, setNumber] = useState(""),
    [heardCaller, setHeardCaller] = useState(false),
    [heardAI, setHeardAI] = useState(false),
    [message, setMessage] = useState(""),
    [status, setStatus] = useState<any>({}),
    [busy, setBusy] = useState(false),
    [confirmCall, setConfirmCall] = useState(false);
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
      toast(typeof result === "string" ? result : "Requested");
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
        trackColor={{ true: "#b9879f", false: "#4a3b48" }}
        thumbColor={checked ? colors.accent : "#d9cdd0"}
      />
    </View>
  );
  return (
    <ReachablePage title="Call audio">
      {isDevicePreview && <Text style={ui.note}>Preview · calls disabled</Text>}
      <View style={ui.section}>
        <Text style={ui.heading}>Audio helper</Text>
        <Text style={ui.note}>
          Run npm run bridge on your computer after setup or a phone reboot.
        </Text>
        <Button
          label="Check audio helper"
          disabled={busy || isDevicePreview}
          onPress={() => void run(() => Agent.probe())}
        />
      </View>
      <View style={ui.section}>
        <Text style={ui.heading}>Test call</Text>
        <Text style={ui.note}>
          Use a consenting tester’s allowed number. Start the agent first.
        </Text>
        <TextInput
          accessibilityLabel="Test call number"
          value={number}
          onChangeText={setNumber}
          keyboardType="phone-pad"
          autoCapitalize="none"
          placeholder="+919884116525"
          placeholderTextColor="#a8949f"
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
          onPress={() => setConfirmCall(true)}
        />
        <Text style={ui.note}>{status.message || "Agent stopped"}</Text>
      </View>
      <View style={ui.section}>
        <Text style={ui.heading}>Result</Text>
        {confirmation(
          "Transcript captured the caller",
          heardCaller,
          setHeardCaller,
        )}
        {confirmation("Caller heard the AI clearly", heardAI, setHeardAI)}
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
      <BottomSheet
        visible={confirmCall}
        title="Place a SIM call?"
        closeLabel="Cancel"
        onClose={() => setConfirmCall(false)}
      >
        <Text style={[ui.body, { color: colors.text, textAlign: "center" }]}>
          {number}
        </Text>
        <Button
          label="Call"
          primary
          onPress={() => {
            setConfirmCall(false);
            setHeardAI(false);
            setHeardCaller(false);
            void run(() => Agent.placeProbeCall(number));
          }}
        />
      </BottomSheet>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </ReachablePage>
  );
}
