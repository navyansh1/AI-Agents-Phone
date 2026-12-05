import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { ReachablePage } from "../components/ReachablePage";
import { Badge } from "../components/Badge";
import { colors, InfoRow, ui, radius } from "../ui";
import { callCost, rupees } from "../pricing";
import { duration, get, pretty, query, useLive, when, type Call, type Turn } from "../workspace";

// One call: outcome, summary and the live transcript (refreshes while the call is running).
export default function CallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
  return (
    <ReachablePage title={pretty(c?.to) || "Call"}>
      {!c ? (
        call.loading ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Text style={[ui.body, { textAlign: "center" }]}>{call.error || "Call not found"}</Text>
        )
      ) : (
        <>
          <View style={{ alignItems: "center", gap: 8 }}>
            <Badge status={c.status} />
            <Text style={ui.note}>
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
                <Text selectable style={ui.body}>
                  {c.mission.split(". Earlier conversation")[0]}
                </Text>
              </View>
            )}
          </View>
          {!!c.error && !/^[A-Z_]+$/.test(c.error) && c.status !== "completed" && <Text style={[ui.body, { color: colors.danger }]}>{c.error}</Text>}
          <View style={ui.surface}>
            <Text style={ui.label}>Summary</Text>
            <Text selectable style={ui.body}>
              {c.summary ||
                (c.summaryStatus === "pending"
                  ? "Writing the summary…"
                  : c.summaryStatus === "no_transcript"
                    ? "Nothing was said on this call."
                    : "No summary for this call.")}
            </Text>
          </View>
          {lines.length > 0 && (
            <View style={[ui.surface, { gap: 10 }]}>
              <Text style={ui.label}>Transcript</Text>
              {lines.map((t) => {
                const ai = t.role === "agent";
                const system = t.role === "system";
                return (
                  <View
                    key={t.sequence}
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
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}
    </ReachablePage>
  );
}
