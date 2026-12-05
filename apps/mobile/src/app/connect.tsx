import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Pressable, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { ReachablePage } from "../components/ReachablePage";
import { useToast } from "../components/Toast";
import { colors, radius, ui } from "../ui";
import { Agent } from "../agent";
import { relay } from "../server";
import { sha256 } from "../sha256";
import { add, query, when } from "../workspace";
import { playSound } from "../sound";

// Connect AI apps: one tap makes a private MCP link and copies it. The secret comes from two
// Firestore auto-IDs (SecureRandom on Android); only its SHA-256 is stored, under
// users/{uid}/connectors/{hash}, so it works on every app version.
type Link = { id: string; name: string; createdAt: number; lastUsedAt?: number; tmp?: boolean };
const apps = [
  { name: "Claude", how: "Claude → Settings → Connectors → Add custom connector → paste" },
  { name: "ChatGPT", how: "ChatGPT → Settings → Connectors → Create → paste as the server URL" },
  { name: "Other app", how: "Any MCP app: add a remote (HTTP) server and paste" },
];
const stamp = () => Date.now();

async function secret() {
  const ids: string[] = [];
  for (let i = 0; i < 2; i++) {
    const id: string = await add("connectors", { tmp: true, createdAt: stamp() });
    ids.push(id);
    await Agent.workspaceDelete(`connectors/${id}`).catch(() => {});
  }
  return ids.join("");
}

export default function Connect() {
  const toast = useToast();
  const [links, setLinks] = useState<Link[]>([]);
  const [fresh, setFresh] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const load = useCallback(
    () =>
      query<Link>("connectors", null, false, 100)
        .then((all) => setLinks(all.filter((l) => !l.tmp && l.name).sort((a, b) => b.createdAt - a.createdAt)))
        .catch((e: Error) => toast(e.message)),
    [toast],
  );
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const connect = async (name: string) => {
    setBusy(name);
    try {
      const key = await secret();
      const hash = sha256(key);
      await Agent.workspaceUpdate(`connectors/${hash}`, JSON.stringify({ name, hash, createdAt: stamp() }));
      const link = `${relay}/mcp/${key}`;
      await Clipboard.setStringAsync(link);
      setFresh((f) => ({ ...f, [name]: link }));
      toast(`Link copied. Paste it in ${name}`);
      playSound("connected");
      await load();
    } catch (e) {
      playSound("error");
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const revoke = async (l: Link) => {
    await Agent.workspaceDelete(`connectors/${l.id}`).catch((e: Error) => toast(e.message));
    toast(`${l.name} disconnected`);
    setFresh(({ [l.name]: _, ...rest }) => rest);
    await load();
  };

  return (
    <ReachablePage title="Connect AI apps">
      <Text style={[ui.body, { textAlign: "center" }]}>
        Let Claude or ChatGPT use your phone: find shops, make calls, read results. Keep links private.
      </Text>
      {apps.map((a) => {
        const live = links.filter((l) => l.name === a.name);
        const connected = live.length > 0;
        return (
          <View key={a.name} style={[ui.surface, connected && { borderWidth: 1, borderColor: colors.accent }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ui.title}>{a.name}</Text>
                <Text style={ui.note}>
                  {connected ? (live[0].lastUsedAt ? `Connected · used ${when(live[0].lastUsedAt)}` : "Connected · not used yet") : "Not connected"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={!!busy}
                onPress={() => void connect(a.name)}
                style={({ pressed }) => ({
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                  borderRadius: radius.pill,
                  backgroundColor: connected ? "transparent" : colors.accent,
                  borderWidth: 1,
                  borderColor: colors.accent,
                  opacity: pressed || busy === a.name ? 0.6 : 1,
                })}
              >
                <Text style={{ fontFamily: "Allo-SemiBold", color: connected ? colors.accent : colors.background }}>
                  {busy === a.name ? "…" : connected ? "New link" : "Connect"}
                </Text>
              </Pressable>
            </View>
            {!!fresh[a.name] && (
              <View style={{ gap: 6 }}>
                <Text selectable numberOfLines={2} style={[ui.note, { color: colors.accent }]}>
                  {fresh[a.name]}
                </Text>
                <Text style={ui.note}>Copied. {a.how}.</Text>
              </View>
            )}
            {live.map((l) => (
              <View key={l.id} style={[ui.infoRow, { paddingVertical: 6 }]}>
                <Text style={ui.note}>Link from {when(l.createdAt)}</Text>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void revoke(l)}>
                  <Text style={[ui.note, { color: colors.danger }]}>Disconnect</Text>
                </Pressable>
              </View>
            ))}
          </View>
        );
      })}
    </ReachablePage>
  );
}
