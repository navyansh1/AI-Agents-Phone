import React, { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { Agent } from "../agent";
import { refreshAccount } from "../account";
import { Button, colors, ui } from "../ui";
import { BottomSheet } from "./BottomSheet";
import { useToast } from "./Toast";
import { playSound } from "../sound";

/** Guest → account. Native links the email to the same uid, so calls, knowledge and settings stay. */
export function CreateAccount() {
  const toast = useToast();
  const [open, setOpen] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const create = async () => {
    if (busy) return;
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter your email.");
    if (password.length < 6) return setError("Use a password with at least 6 characters.");
    setBusy(true);
    try {
      await Agent.signUp(email.trim(), password);
      await refreshAccount();
      setOpen(false);
      setPassword("");
      playSound("passed");
      toast("Account created. Everything carried over.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button label="Create account" primary icon="workspace" leading onPress={() => setOpen(true)} />
      <BottomSheet
        visible={open}
        title="Create account"
        closeLabel="Not now"
        action={{ label: busy ? "Please wait…" : "Create account", onPress: () => void create() }}
        onClose={() => setOpen(false)}
      >
        <Text style={[ui.note, { textAlign: "center" }]}>Your calls and settings stay. Adds the web dashboard and AI apps.</Text>
        <View style={{ gap: 6 }}>
          <Text style={ui.label}>Email</Text>
          <TextInput
            accessibilityLabel="Email"
            value={email}
            onChangeText={setEmail}
            style={ui.input}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
          />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={ui.label}>Password</Text>
          <TextInput
            accessibilityLabel="Password"
            value={password}
            onChangeText={setPassword}
            style={ui.input}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            placeholder="6+ characters"
            placeholderTextColor="#a8949f"
          />
        </View>
        {!!error && <Text style={[ui.note, { color: colors.danger, textAlign: "center" }]}>{error}</Text>}
      </BottomSheet>
    </>
  );
}
