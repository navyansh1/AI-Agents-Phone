import React, { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { ReachablePage } from "../components/ReachablePage";
import { useToast } from "../components/Toast";
import { colors, ui, radius } from "../ui";
import { api, needsUpdate, serverReady } from "../server";
import { when } from "../workspace";

// Connect AI apps: one tap makes a private MCP link and copies it; paste it into the app as a
// custom connector. Only a hash of each link is stored, so it is shown once.
type Link = { id: string; name: string; createdAt: number; lastUsedAt: number };
const apps = [
  { name: "Claude", how: "Claude → Settings → Connectors → Add custom connector → paste" },
  { name: "ChatGPT", how: "ChatGPT → Settings → Connectors → Create → paste as the MCP server URL" },
  { name: "Other app", how: "Any MCP client: add a remote (HTTP) server and paste" },
];

export default function Connect() {
  const toast = useToast();
  const [links, setLinks] = useState<Link[]>([]);
  const [fresh, setFresh] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(serverReady ? "" : needsUpdate);
  const load = () => api<Link[]>("/connectors").then(setLinks).catch((e) => setError(e.message));
  useEffect(() => {
    if (serverReady) void load();
  }, []);
  const connect = async (name: string) => {
    setBusy(name);
    try {
      const { link } = await api<{ link: string }>("/connectors", { body: { name } });
      await Clipboard.setStringAsync(link);
      setFresh((f) => ({ ...f, [name]: link }));
      toast("Link copied. Paste it in " + name);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const revoke = async (l: Link) => {
    try {
      await api(`/connectors/${l.id}`, { method: "DELETE" });
      toast(`${l.name} disconnected`);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <ReachablePage title="Connect AI apps">
      <Text style={[ui.body, { textAlign: "center" }]}>
        Let Claude or ChatGPT use your phone: find shops, make calls, read results. Treat a link like a password.
      </Text>
      {!!error && <Text style={[ui.note, { color: colors.danger, textAlign: "center" }]}>{error}</Text>}
      {apps.map((a) => {
        const live = links.filter((l) => l.name === a.name);
        const connected = live.length > 0;
        return (
          <View key={a.name} style={[ui.surface, connected && { borderWidth: 1, borderColor: colors.accent }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={ui.title}>{a.name}</Text>
                <Text style={ui.note}>
                  {connected
                    ? live[0].lastUsedAt
                      ? `Connected · used ${when(live[0].lastUsedAt)}`
                      : "Connected · waiting for first use"
                    : "Not connected"}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={!!busy || !serverReady}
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
