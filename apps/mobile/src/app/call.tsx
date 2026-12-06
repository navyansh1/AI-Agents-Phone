import React, { useState } from "react";
import { Rich } from "../components/Rich";
import { useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useToast } from "../components/Toast";
import { Enter, Skeleton } from "../motion";
import { ReachablePage } from "../components/ReachablePage";
import { Badge } from "../components/Badge";
import { colors, InfoRow, ui, radius } from "../ui";
import { callCost, rupees } from "../pricing";
import { duration, get, pretty, query, useLive, when, type Call, type Turn } from "../workspace";
import { useContactNames } from "../contacts";

// One call: outcome, summary and the live transcript (refreshes while the call is running).
export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const nameOf = useContactNames();
  const [taskOpen, setTaskOpen] = useState(false);
  const call = useLive(() => get<Call>(`calls/${id}`), null as Call | null, 5000);
  const turns = useLive(() => query<Turn>(`calls/${id}/turns`, "sequence", false, 500), [] as Turn[], 5000);
  const c = call.data;
  // Live transcription arrives in fragments; join consecutive lines from the same speaker.
  const lines = turns.data.reduce<Turn[]>((out, t) => {
    const last = out[out.length - 1];
    if (last && last.role === t.role && t.role !== "system")
      out[out.length - 1] = { ...last, text: (last.text + (/^[\s,.!?']/.test(t.text) ? "" : " ") + t.text).replace(/\s+/g, " ") };
    else out.push(t);
    return out;
  }, []);
  if (c?.direction === "sms") return <ReachablePage title="SMS sent"><Text style={ui.label}>{pretty(c.to)} · {when(c.createdAt)}</Text><Text selectable style={ui.body}>{c.summary}</Text></ReachablePage>;
  return (
    <ReachablePage title={nameOf(c?.to) || pretty(c?.to) || "Call"}>
      {!c ? (
        call.loading ? (
          <Skeleton height={220} />
        ) : (
          <Text style={[ui.body, { textAlign: "center" }]}>{call.error || "Call not found"}</Text>
        )
      ) : (
        <>
          <View style={{ alignItems: "center", gap: 8 }}>
            <Badge status={c.status} />
            <Text style={ui.note}>
              {nameOf(c.to) ? `${pretty(c.to)} · ` : ""}
              {c.direction === "inbound" ? "Incoming" : "Outgoing"}
              {c.ownerCall ? " · your assistant" : ""}
              {c.probe ? " · audio test" : ""} · {when(c.createdAt)}
            </Text>
          </View>
          <View style={ui.surface}>
            <InfoRow label="Duration" value={duration(c.durationSeconds)} />
            <InfoRow label="Est. AI cost" value={rupees(callCost(c.durationSeconds || 0))} />
            {!!c.handoff && <InfoRow label="Transfer to you" value={c.handoff} />}
            {!!c.mission && (
              <View style={{ gap: 4, paddingTop: 6 }}>
                <Text style={ui.label}>Task</Text>
                {/* Tasks can be long (campaign context, reports): three lines until expanded. */}
                <Text selectable style={ui.body} numberOfLines={taskOpen ? undefined : 3}>
                  {c.mission.split(". Earlier conversation")[0]}
                </Text>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setTaskOpen(!taskOpen)}>
                  <Text style={[ui.note, { color: colors.accent }]}>{taskOpen ? "Show less" : "Show more"}</Text>
                </Pressable>
              </View>
            )}
          </View>
          {!!c.error && !/^[A-Z_]+$/.test(c.error) && c.status !== "completed" && <Text style={[ui.body, { color: colors.danger }]}>{c.error}</Text>}
          <View style={ui.surface}>
            <Text style={ui.label}>Summary</Text>
            <Rich
              style={ui.body}
              text={
                c.summary ||
                (c.summaryStatus === "pending"
                  ? "Writing the summary…"
                  : c.summaryStatus === "no_transcript"
                    ? "Nothing was said on this call."
                    : "No summary for this call.")
              }
            />
          </View>
          {lines.length > 0 && (
            <View style={[ui.surface, { gap: 10 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={ui.label}>Transcript</Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() =>
                    void Clipboard.setStringAsync(lines.map((t) => `${t.role === "agent" ? "DialSonic" : t.role === "system" ? "—" : "Caller"}: ${t.text}`).join("\n"))
                      .then(() => toast("Transcript copied"))
                  }
                >
                  <Text style={[ui.note, { color: colors.accent, fontFamily: "Allo-SemiBold" }]}>Copy</Text>
                </Pressable>
              </View>
              {/* Long calls scroll inside the card so the page stays short. */}
              <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 10 }}>
              {lines.map((t, i) => {
                const ai = t.role === "agent";
                const system = t.role === "system";
                return (
                  <Enter
                    key={t.sequence}
                    index={i}
                    style={{
                      alignSelf: system ? "center" : ai ? "flex-start" : "flex-end",
                      maxWidth: "88%",
                      backgroundColor: system ? "transparent" : ai ? "#332734" : "#f3d6b026",
                      borderRadius: radius.box,
                      paddingHorizontal: system ? 0 : 12,
                      paddingVertical: system ? 0 : 8,
                    }}
                  >
                    <Text selectable style={system ? [ui.note, { textAlign: "center" }] : [ui.body, { color: colors.text }]}>
                      {t.text}
                    </Text>
                  </Enter>
                );
              })}
              </ScrollView>
            </View>
          )}
        </>
      )}
    </ReachablePage>
  );
}
