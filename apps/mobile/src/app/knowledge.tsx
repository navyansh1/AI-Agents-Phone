import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { ReachablePage } from "../components/ReachablePage";
import { useToast } from "../components/Toast";
import { Button, colors, ui } from "../ui";
import { api, needsUpdate, serverReady } from "../server";

// Knowledge base: one long prompt plus files (PDF, Excel, CSV, Word, images). The server
// turns files into text and compiles everything; the phone adds it to every call.
type Kb = { prompt: string; files: { id: string; name: string; chars: number }[]; chars: number; truncated: boolean };

export default function Knowledge() {
  const toast = useToast();
  const [kb, setKb] = useState<Kb | null>(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(serverReady ? "" : needsUpdate);
  const load = () =>
    api<Kb>("/kb")
      .then((k) => {
        setKb(k);
        setPrompt(k.prompt);
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    if (serverReady) void load();
  }, []);
  const work = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label);
    try {
      const done = await fn();
      await load();
      if (done) toast(done);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const addFiles = () =>
    work("upload", async () => {
      const picked = await DocumentPicker.getDocumentAsync({
        multiple: true,
        base64: true,
        copyToCacheDirectory: true,
        type: ["application/pdf", "image/*", "text/*", "application/vnd.*", "application/msword", "application/octet-stream"],
      });
      if (picked.canceled) return;
      for (const f of picked.assets) {
        if ((f.size || 0) > 20_000_000) throw new Error(`${f.name} is over 20 MB`);
        if (!f.base64) throw new Error(`Could not read ${f.name}`);
        await api("/kb/files", { body: { name: f.name, mimeType: f.mimeType || "", data: f.base64 } });
      }
      return `${picked.assets.length} file${picked.assets.length > 1 ? "s" : ""} added`;
    });

  return (
    <ReachablePage title="Knowledge base">
      <Text style={[ui.body, { textAlign: "center" }]}>
        Everything DialSonic should know on calls: who you are, products, prices, policies and how to talk.
      </Text>
      {!!error && <Text style={[ui.note, { color: colors.danger, textAlign: "center" }]}>{error}</Text>}
      {serverReady && !kb && !error && <ActivityIndicator color={colors.accent} />}
      {kb && (
        <>
          <View style={ui.surface}>
            <Text style={ui.label}>About you and your business</Text>
            <TextInput
              style={[ui.input, { minHeight: 180, textAlignVertical: "top" }]}
              value={prompt}
              onChangeText={setPrompt}
              multiline
              placeholder="e.g. I'm Navyansh, a YouTuber in Chennai. For work enquiries, take name, company and budget…"
              placeholderTextColor="#a8949f"
              accessibilityLabel="Knowledge base text"
            />
            <Button
              label={busy === "save" ? "Saving…" : "Save"}
              primary
              disabled={!!busy || prompt === kb.prompt}
              onPress={() => void work("save", () => api("/kb/prompt", { body: { prompt } }).then(() => "Saved"))}
            />
          </View>
          <View style={ui.surface}>
            <Text style={ui.label}>Files</Text>
            {kb.files.map((f) => (
              <View key={f.id} style={[ui.infoRow, { paddingVertical: 8 }]}>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={[ui.body, { color: colors.text }]}>
                    {f.name}
                  </Text>
                  <Text style={ui.note}>{f.chars.toLocaleString("en-IN")} characters read</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${f.name}`}
                  hitSlop={8}
                  disabled={!!busy}
                  onPress={() => void work("delete", () => api(`/kb/files/${f.id}`, { method: "DELETE" }).then(() => "Removed"))}
                >
                  <Text style={[ui.note, { color: colors.danger }]}>Remove</Text>
                </Pressable>
              </View>
            ))}
            {!kb.files.length && <Text style={ui.note}>PDFs, Excel or CSV price lists, Word documents and photos of menus all work.</Text>}
            <Button
              label={busy === "upload" ? "Reading files…" : "Add files"}
              icon="workspace"
              leading
              disabled={!!busy}
              onPress={() => void addFiles()}
            />
          </View>
          <Text style={[ui.note, { textAlign: "center" }]}>
            {kb.chars.toLocaleString("en-IN")} characters in total
            {kb.truncated ? ". Over the 60,000 limit, so the end is cut off; remove or shorten files." : "."}
          </Text>
        </>
      )}
    </ReachablePage>
  );
}
