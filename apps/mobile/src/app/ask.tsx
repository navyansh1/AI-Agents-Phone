import React, { useEffect, useRef, useState } from "react";
import { Rich } from "../components/Rich";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import * as Location from "expo-location";
import { Screen } from "../components/Screen";
import { BackArrow } from "../components/BackArrow";
import { colors, ui, radius } from "../ui";
import { needsUpdate, phone, serverReady } from "../server";
import { playSound } from "../sound";

// Ask DialSonic: tell the phone what to do in plain words. The server agent finds places,
// makes and schedules SIM calls, reads results, searches the web and keeps notes.
type Msg = { role: "user" | "model"; text: string; at: number };
const ideas = [
  "Find 5 flower shops near me and ask the price of a rose bouquet",
  "Call me in 10 minutes and remind me to leave for the meeting",
  "What happened on my last calls?",
  "Remember that I prefer evening deliveries",
];

async function here() {
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return undefined;
    const p = await Location.getLastKnownPositionAsync();
    return p ? `${p.coords.latitude},${p.coords.longitude}` : undefined;
  } catch {
    return undefined;
  }
}

export default function Ask() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(serverReady ? "" : needsUpdate);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (serverReady)
      phone<{ messages: Msg[] }>("assistantHistory")
        .then((r) => setMessages(r.messages))
        .catch((e) => setError(e.message));
  }, []);
  const send = async (value = text) => {
    const said = value.trim();
    if (!said || busy) return;
    setText("");
    setError("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", text: said, at: Date.now() }]);
    try {
      const r = await phone<{ messages: Msg[] }>("assistantAsk", said, (await here()) || null);
      setMessages(r.messages);
      playSound("reply");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const clear = () =>
    phone<{ messages: Msg[] }>("assistantClear")
      .then((r) => setMessages(r.messages))
      .catch((e) => setError(e.message));

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen>
        <View style={s.header}>
          <BackArrow onPress={() => router.dismissTo("/")} />
          <Text accessibilityRole="header" style={[ui.title, { fontSize: 34, lineHeight: 42 }]}>
            Ask DialSonic
          </Text>
          {messages.length > 0 && (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={clear} style={s.clear}>
              <Text style={ui.note}>Clear</Text>
            </Pressable>
          )}
        </View>
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[ui.page, { flexGrow: 1, justifyContent: messages.length ? "flex-end" : "center", gap: 10 }]}
        >
          {!messages.length && (
            <View style={{ gap: 12 }}>
              <Text style={[ui.body, { textAlign: "center" }]}>
                Tell your phone what to do. It can find places, call them for you, call you back, search the web and
                remember things.
              </Text>
              {ideas.map((idea) => (
                <Pressable
                  key={idea}
                  accessibilityRole="button"
                  disabled={!serverReady}
                  onPress={() => void send(idea)}
                  style={({ pressed }) => [s.idea, pressed && { opacity: 0.7 }]}
                >
                  <Text style={[ui.body, { color: colors.text }]}>{idea}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {messages.map((m, i) => (
            <View key={`${m.at}-${i}`} style={[s.bubble, m.role === "user" ? s.mine : s.theirs]}>
              {m.role === "user" ? (
                <Text selectable style={[ui.body, { color: colors.background }]}>{m.text}</Text>
              ) : (
                <Rich text={m.text} style={[ui.body, { color: colors.text }]} />
              )}
            </View>
          ))}
          {busy && (
            <View style={[s.bubble, s.theirs, { flexDirection: "row", gap: 8, alignItems: "center" }]}>
              <ActivityIndicator size="small" color={colors.accent} />
              <Text style={ui.note}>Working on it…</Text>
            </View>
          )}
          {!!error && <Text style={[ui.note, { color: colors.danger, textAlign: "center" }]}>{error}</Text>}
        </ScrollView>
        <View style={s.bar}>
          <TextInput
            style={[ui.input, { flex: 1, maxHeight: 120 }]}
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Find, call, remind, ask…"
            placeholderTextColor="#a8949f"
            accessibilityLabel="Message DialSonic"
            editable={serverReady}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            disabled={busy || !text.trim() || !serverReady}
            onPress={() => void send()}
            style={[s.send, (busy || !text.trim()) && { opacity: 0.4 }]}
          >
            <Text style={{ color: colors.background, fontFamily: "Allo-Bold", fontSize: 18 }}>↑</Text>
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  header: { height: 64, marginTop: "14%", justifyContent: "center", alignItems: "center" },
  clear: { position: "absolute", right: 20 },
  idea: { borderWidth: 0.75, borderColor: "#bdaab9", backgroundColor: "#332734", borderRadius: radius.box, padding: 14 },
  bubble: { maxWidth: "86%", borderRadius: radius.box, paddingHorizontal: 14, paddingVertical: 10 },
  mine: { alignSelf: "flex-end", backgroundColor: colors.accent, borderBottomRightRadius: 6 },
  theirs: { alignSelf: "flex-start", backgroundColor: "#332734", borderBottomLeftRadius: 6 },
  bar: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 6 },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accent,
  },
});
