import React, { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { ReachablePage } from "../components/ReachablePage";
import { useToast } from "../components/Toast";
import { Button, Collapse, colors, ui, radius } from "../ui";
import { Agent } from "../agent";
import { isSheet, phone, serverReady, sheetText } from "../server";
import { add, get, query, type Device } from "../workspace";
import { isOnline, makeCommand } from "../../../../packages/core";
import { playSound } from "../sound";

// Knowledge base: your text plus files (PDF, Excel, CSV, Word, images). Read straight from the
// workspace, so it works on every app version; adding files goes through the DialSonic server.
type KbFile = { id: string; name: string; mimeType?: string; text: string; createdAt: number };
type Blob = { data: string; mimeType: string; name: string };
const stamp = () => Date.now();

export default function Knowledge() {
  const toast = useToast();
  const [prompt, setPrompt] = useState("");
  const [saved, setSaved] = useState("");
  const [files, setFiles] = useState<KbFile[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [blobs, setBlobs] = useState<Record<string, Blob | null>>({});
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    try {
      const [settings, list] = await Promise.all([
        get<{ prompt?: string }>("knowledge/settings"),
        query<KbFile>("knowledge/settings/files", "createdAt", false, 100),
      ]);
      setPrompt(settings?.prompt || "");
      setSaved(settings?.prompt || "");
      setFiles(list);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
      setFiles([]);
    }
  }, [toast]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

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
  // Older app builds use the phone's own reference text on calls; keep it in step.
  const syncPhone = async (text: string) => {
    const phone = (await query<Device>("devices", null, false, 20)).find(isOnline);
    if (phone) await add("commands", { ...makeCommand(phone.id, "settings"), settings: { knowledge: text.slice(0, 12000) } });
  };
  const save = () =>
    work("save", async () => {
      await Agent.workspaceUpdate("knowledge/settings", JSON.stringify({ prompt, updatedAt: stamp() }));
      if (serverReady) await phone("kbSavePrompt", prompt);
      else await syncPhone([prompt, ...(files || []).map((f) => `## ${f.name}\n${f.text}`)].join("\n\n"));
      playSound("saved");
      return "Saved";
    });
  const addFiles = () =>
    work("upload", async () => {
      const picked = await DocumentPicker.getDocumentAsync({ multiple: true, base64: true, copyToCacheDirectory: true, type: ["*/*"] });
      if (picked.canceled) return;
      for (const f of picked.assets) {
        if ((f.size || 0) > 20_000_000) throw new Error(`${f.name} is over 20 MB`);
        if (!f.base64) throw new Error(`Could not read ${f.name}`);
        // Spreadsheets are read here; PDFs, photos and documents are read by Gemini on the phone.
        await phone("kbAddFile", f.name, f.mimeType || "", f.base64, isSheet(f.name, f.mimeType || "") ? sheetText(f.base64) : null);
      }
      return `${picked.assets.length} file${picked.assets.length > 1 ? "s" : ""} added`;
    });
  const remove = (f: KbFile) =>
    work("delete", async () => {
      if (serverReady) await phone("kbRemoveFile", f.id);
      else {
        await Agent.workspaceDelete(`knowledge/settings/files/${f.id}`);
        await Agent.workspaceDelete(`knowledge/settings/blobs/${f.id}`).catch(() => {});
        await Agent.workspaceUpdate("knowledge/settings", JSON.stringify({ prompt: saved, updatedAt: stamp() }));
      }
      setOpen(null);
      return "Removed";
    });
  const expand = async (f: KbFile) => {
    setOpen(open === f.id ? null : f.id);
    if (!(f.id in blobs)) {
      const blob = await get<Blob>(`knowledge/settings/blobs/${f.id}`).catch(() => null);
      setBlobs((b) => ({ ...b, [f.id]: blob }));
    }
  };
  const openFile = async (f: KbFile, blob: Blob) => {
    try {
      const path = `${FileSystem.cacheDirectory}${f.name.replace(/[^\w.-]/g, "_")}`;
      await FileSystem.writeAsStringAsync(path, blob.data, { encoding: FileSystem.EncodingType.Base64 });
      await Sharing.shareAsync(path, { mimeType: blob.mimeType || undefined, dialogTitle: f.name });
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const total = prompt.length + (files || []).reduce((n, f) => n + f.text.length, 0);

  return (
    <ReachablePage title="Knowledge base">
      <Text style={[ui.body, { textAlign: "center" }]}>What DialSonic knows on every call.</Text>
      {files === null ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <>
          <View style={ui.surface}>
            <Text style={ui.label}>About you and your business</Text>
            <TextInput
              style={[ui.input, { minHeight: 180, textAlignVertical: "top" }]}
              value={prompt}
              onChangeText={setPrompt}
              multiline
              placeholder="Who you are, what you sell, prices, timings, how to talk to callers…"
              placeholderTextColor="#a8949f"
              accessibilityLabel="Knowledge base text"
            />
            <Button label={busy === "save" ? "Saving…" : "Save"} primary disabled={!!busy || prompt === saved} onPress={() => void save()} />
          </View>

          <View style={ui.surface}>
            <Text style={ui.label}>Files</Text>
            {files.map((f) => {
              const blob = blobs[f.id];
              const isImage = (f.mimeType || blob?.mimeType || "").startsWith("image/");
              return (
                <View key={f.id} style={{ borderTopWidth: 0.5, borderTopColor: colors.border, paddingTop: 10 }}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === f.id }} onPress={() => void expand(f)}>
                    <Text numberOfLines={1} style={[ui.body, { color: colors.text, fontFamily: "Allo-SemiBold" }]}>
                      {f.name}
                    </Text>
                    <Text style={ui.note}>
                      {f.text.length.toLocaleString("en-IN")} characters read · tap to {open === f.id ? "close" : "view"}
                    </Text>
                  </Pressable>
                  <Collapse open={open === f.id}>
                    <View style={{ gap: 10, paddingVertical: 10 }}>
                      {isImage && blob && (
                        <Image
                          source={{ uri: `data:${blob.mimeType};base64,${blob.data}` }}
                          style={{ width: "100%", height: 220, borderRadius: radius.box }}
                          resizeMode="contain"
                          accessibilityLabel={f.name}
                        />
                      )}
                      <Text selectable style={[ui.note, { maxHeight: 260 }]} numberOfLines={14}>
                        {f.text || "No text could be read from this file."}
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        {blob && (
                          <View style={{ flex: 1 }}>
                            <Button label="Open file" onPress={() => void openFile(f, blob)} />
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Button label="Remove" danger disabled={!!busy} onPress={() => void remove(f)} />
                        </View>
                      </View>
                    </View>
                  </Collapse>
                </View>
              );
            })}
            {!files.length && <Text style={ui.note}>Price lists, menus, brochures, FAQs: PDFs, Excel, Word or photos.</Text>}
            <Button
              label={busy === "upload" ? "Reading files…" : "Add files"}
              icon="workspace"
              leading
              disabled={!!busy || !serverReady}
              onPress={() => void addFiles()}
            />
            {!serverReady && <Text style={ui.note}>Adding files arrives with the next app version.</Text>}
          </View>
          <Text style={[ui.note, { textAlign: "center" }]}>
            {total.toLocaleString("en-IN")} characters{total > 60000 ? " · over the 60,000 limit, so the end is cut off" : ""}
          </Text>
        </>
      )}
    </ReachablePage>
  );
}
