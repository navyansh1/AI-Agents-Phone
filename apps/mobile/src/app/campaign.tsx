import React, { useMemo, useState } from "react";
import { router } from "expo-router";
import { ScrollView, Switch, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { ReachablePage } from "../components/ReachablePage";
import { useToast } from "../components/Toast";
import { Button, colors, InfoRow, ui, radius } from "../ui";
import { api, needsUpdate, serverReady } from "../server";
import { add, query, type Device } from "../workspace";
import { isOnline } from "../../../../packages/core";
import { playSound } from "../sound";

// Excel/CSV → calling campaign. Finds the phone column, gives every other column to the AI
// as context, fills {Column} placeholders in the task and spaces the calls out.
type Row = Record<string, string>;
const phoneHeader = /phone|mobile|number|contact|whatsapp|cell/i;
const toE164 = (raw: unknown) => {
  const d = String(raw ?? "").replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(d)) return d;
  if (/^\d{10}$/.test(d)) return "+91" + d;
  if (/^0\d{10}$/.test(d)) return "+91" + d.slice(1);
  if (/^91\d{10}$/.test(d)) return "+" + d;
  return null;
};

export default function Campaign() {
  const toast = useToast();
  const [file, setFile] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [phoneCol, setPhoneCol] = useState("");
  const [task, setTask] = useState("Introduce yourself, ask {Name} if they are interested in {Product}, and note their answer.");
  const [useColumns, setUseColumns] = useState(true);
  const [spacing, setSpacing] = useState(2);
  const [busy, setBusy] = useState("");
  const headers = rows[0] ? Object.keys(rows[0]) : [];
  const people = useMemo(
    () => rows.map((row) => ({ row, phone: toE164(row[phoneCol]) })).filter((p) => p.phone) as { row: Row; phone: string }[],
    [rows, phoneCol],
  );
  const missionFor = (r: Row) => {
    const filled = task.replace(/\{([^}]+)\}/g, (_, k: string) => r[k] ?? r[Object.keys(r).find((h) => h.toLowerCase() === k.toLowerCase()) || ""] ?? "");
    const context = Object.entries(r)
      .filter(([k, v]) => k !== phoneCol && v)
      .map(([k, v]) => `${k}: ${v}`)
      .join("; ");
    return (useColumns && context ? `${filled}\nAbout this person: ${context}` : filled).slice(0, 2900);
  };

  const pick = async () => {
    setBusy("read");
    try {
      const picked = await DocumentPicker.getDocumentAsync({ base64: true, copyToCacheDirectory: true, type: ["*/*"] });
      if (picked.canceled) return;
      const f = picked.assets[0];
      if (!f.base64) throw new Error("Could not read the file");
      const { rows: data } = await api<{ rows: Row[] }>("/sheet", { body: { name: f.name, data: f.base64 } });
      if (!data.length) throw new Error("The sheet is empty");
      const keys = Object.keys(data[0]);
      const guess =
        keys.find((k) => phoneHeader.test(k)) ||
        keys.find((k) => data.filter((r) => toE164(r[k])).length > data.length / 2) ||
        keys[0];
      setFile(f.name);
      setRows(data);
      setPhoneCol(guess);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  const start = async () => {
    setBusy("queue");
    try {
      const phone = (await query<Device>("devices", null, false, 20)).find(isOnline);
      if (!phone) throw new Error("The phone agent is offline. Start it from the home screen.");
      const batchId = `c${Date.now().toString(36)}`;
      const begin = Date.now();
      for (const [i, p] of people.entries()) {
        const notBefore = begin + i * spacing * 60_000;
        await add("commands", {
          deviceId: phone.id,
          type: "call",
          to: p.phone,
          mission: missionFor(p.row),
          status: "pending",
          createdAt: Date.now(),
          notBefore,
          expiresAt: notBefore + 15 * 60_000,
          batchId,
          source: "campaign",
          addToAllowlist: true,
        });
      }
      toast(`${people.length} calls scheduled, ${spacing} min apart`);
      playSound("sent");
      router.replace("/dashboard");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };

  return (
    <ReachablePage title="Calling campaign">
      <Text style={[ui.body, { textAlign: "center" }]}>
        Pick an Excel or CSV sheet. DialSonic finds the phone column, uses the other columns as context and calls everyone
        one by one.
      </Text>
      {!serverReady && <Text style={[ui.note, { color: colors.danger, textAlign: "center" }]}>{needsUpdate}</Text>}
      <Button
        label={busy === "read" ? "Reading sheet…" : file ? "Choose another sheet" : "Choose sheet"}
        icon="tasks"
        primary={!file}
        leading={!!file}
        disabled={!!busy || !serverReady}
        onPress={() => void pick()}
      />
      {!!rows.length && (
        <>
          <View style={ui.surface}>
            <InfoRow label="Sheet" value={file} />
            <InfoRow label="Rows" value={String(rows.length)} />
            <InfoRow label="Numbers found" value={String(people.length)} />
            <Text style={[ui.label, { marginTop: 6 }]}>Phone column</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {headers.map((h) => (
                <Text
                  key={h}
                  onPress={() => setPhoneCol(h)}
                  style={[
                    ui.body,
                    {
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: radius.pill,
                      overflow: "hidden",
                      color: h === phoneCol ? colors.background : colors.text,
                      backgroundColor: h === phoneCol ? colors.accent : "#332734",
                    },
                  ]}
                >
                  {h}
                </Text>
              ))}
            </ScrollView>
          </View>
          <View style={ui.surface}>
            <Text style={ui.label}>What should the AI do on each call?</Text>
            <TextInput
              style={[ui.input, { minHeight: 110, textAlignVertical: "top" }]}
              value={task}
              onChangeText={setTask}
              multiline
              maxLength={2000}
              placeholderTextColor="#a8949f"
              accessibilityLabel="Task for each call"
            />
            <Text style={ui.note}>Use {"{Column}"} to insert a value, for example {"{" + (headers.find((h) => h !== phoneCol) || "Name") + "}"}.</Text>
            <View style={ui.infoRow}>
              <Text style={[ui.body, { flex: 1 }]}>Give the AI the other columns as context</Text>
              <Switch
                value={useColumns}
                onValueChange={setUseColumns}
                trackColor={{ true: "#b9879f", false: "#4a3b48" }}
                thumbColor={useColumns ? colors.accent : "#d9cdd0"}
              />
            </View>
            <View style={ui.infoRow}>
              <Text style={ui.body}>Minutes between calls</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[1, 2, 5, 10].map((m) => (
                  <Text
                    key={m}
                    onPress={() => setSpacing(m)}
                    style={[
                      ui.body,
                      {
                        width: 36,
                        textAlign: "center",
                        paddingVertical: 4,
                        borderRadius: radius.pill,
                        overflow: "hidden",
                        color: m === spacing ? colors.background : colors.text,
                        backgroundColor: m === spacing ? colors.accent : "#332734",
                      },
                    ]}
                  >
                    {m}
                  </Text>
                ))}
              </View>
            </View>
          </View>
          {people[0] && (
            <View style={ui.surface}>
              <Text style={ui.label}>First call: {people[0].phone}</Text>
              <Text style={ui.note}>{missionFor(people[0].row)}</Text>
            </View>
          )}
          <Button
            label={busy === "queue" ? "Scheduling…" : `Call ${people.length} ${people.length === 1 ? "person" : "people"}`}
            primary
            disabled={!!busy || !people.length || !task.trim()}
            onPress={() => void start()}
          />
        </>
      )}
    </ReachablePage>
  );
}
