import React, { useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Agent } from "../agent";
import { colors, ui, radius } from "../ui";
import { useToast } from "./Toast";
import { add, plain, pretty, query, useLive, when, type Call, type Device } from "../workspace";
import { isOnline, makeCommand } from "../../../../packages/core";
import { useContactNames } from "../contacts";

// "For you": everything that needs the owner — callers who asked for a human, missed calls,
// people who hung up early — plus the booking calendar and what DialSonic remembers.
type Booking = { id: string; date: string; time: string; name: string; reason?: string; phone?: string; status: string };
type Contact = { id: string; notes?: string };
export type Need = { call: Call; kind: "asked" | "missed" | "dropped"; reason: string };

const stamp = () => Date.now();
const kinds = {
  asked: { label: "Asked for you", tone: colors.accent },
  missed: { label: "Missed call", tone: "#cfabc8" },
  dropped: { label: "Hung up early", tone: "#e5b09a" },
};

/** Calls from the last week that still need the owner, newest first, one per number. */
export function needsYou(calls: Call[], now: number): Need[] {
  const week = now - 7 * 86_400_000;
  const out: Need[] = [];
  for (const c of calls) {
    if (c.direction !== "inbound" || c.ownerCall || c.handledAt || c.createdAt < week || !c.to || c.to === "Unknown") continue;
    const enquiry = (c as Call & { enquiryText?: string }).enquiryText;
    if (enquiry) { out.push({call: c, kind: "asked", reason: enquiry}); continue; }
    if (out.some((n) => n.call.to === c.to)) continue;
    if (calls.some((o) => o.direction === "outbound" && o.to === c.to && o.createdAt > c.createdAt)) continue;
    if (c.handoff || c.handoffReason)
      out.push({ call: c, kind: "asked", reason: c.handoffReason || (c.handoff === "failed" ? "Transfer did not connect" : "Wanted to talk to you") });
    else if (["missed", "rejected", "not_connected"].includes(c.status)) out.push({ call: c, kind: "missed", reason: "Nobody answered" });
    else if (c.status === "completed" && (c.durationSeconds || 0) < 15) out.push({ call: c, kind: "dropped", reason: "Hung up within a few seconds" });
    else if (/(asked|wants?|wanted|requested|would like)( for)?( the owner)? to (be )?call(ed)? back|requested a call ?back|asked (to|for) (speak|talk)(ing)? (to|with) (the owner|a (real )?person|a human|someone)/i.test(plain(c.summary)))
      out.push({ call: c, kind: "asked", reason: plain(c.summary).split("\n")[0].slice(0, 140) });
  }
  return out;
}

export function ForYou({ calls, phone, onChanged }: { calls: Call[]; phone?: Device; onChanged: () => void }) {
  const toast = useToast();
  const nameOf = useContactNames();
  const takesBookings = useLive(
    () => Agent.workspaceGet("settings/features").then((json: string) => !!JSON.parse(json || "{}")?.bookings),
    true,
    60_000,
  ).data;
  const bookings = useLive(() => query<Booking>("bookings", "date", false, 200), [] as Booking[], 30_000);
  const contacts = useLive(() => query<Contact>("contacts", null, false, 200), [] as Contact[], 30_000);
  const [editing, setEditing] = useState<Record<string, string>>({});
  const needs = useMemo(() => needsYou(calls, stamp()), [calls]);
  const days = useMemo(() => {
    const base = stamp();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base + i * 86_400_000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return { key, top: i === 0 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short" }), date: d.getDate() };
    });
  }, []);
  const [day, setDay] = useState(days[0].key);
  const booked = bookings.data.filter((b) => b.status !== "cancelled");
  const onDay = booked.filter((b) => b.date === day).sort((a, b) => a.time.localeCompare(b.time));

  const done = async (c: Call) => {
    await Agent.workspaceUpdate(`calls/${c.id}`, JSON.stringify({ handledAt: stamp() })).catch(() => {});
    onChanged();
  };
  const aiCall = async (c: Call) => {
    try {
      if (!phone || !isOnline(phone)) throw new Error("The phone agent is offline.");
      await add("commands", {
        ...makeCommand(phone.id, "call", c.to, "Call back this person: they called earlier and the owner wants to follow up. Apologise for missing them, introduce yourself as the owner's assistant and help them, or take a message."),
        addToAllowlist: true,
        source: "follow-up",
      });
      await done(c);
      toast(`DialSonic will call ${c.to}`, "sent");
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  const saveNote = async (id: string) => {
    await Agent.workspaceUpdate(`contacts/${id}`, JSON.stringify({ notes: editing[id], updatedAt: stamp() }))
      .then(() => toast("Saved"))
      .catch((e: Error) => toast(e.message));
    setEditing(({ [id]: _, ...rest }) => rest);
    void contacts.reload();
  };

  return (
    <>
      <View style={s.hero}>
        {needs.length ? (
          <>
            <Text style={s.heroCount}>{needs.length}</Text>
            <Text style={ui.body}>{needs.length === 1 ? "person needs you" : "people need you"}</Text>
          </>
        ) : (
          <Text style={[ui.body, { color: colors.accent }]}>✓ All caught up</Text>
        )}
      </View>

      {needs.map(({ call: c, kind, reason }) => (
        <View key={c.id} style={[s.card, { borderLeftColor: kinds[kind].tone }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={[s.kind, { color: kinds[kind].tone }]}>{kinds[kind].label}</Text>
            <Text style={ui.note}>{when(c.createdAt)}</Text>
          </View>
          <Text style={s.number}>{nameOf(c.to) || pretty(c.to)}</Text>
          <Text style={ui.note} numberOfLines={3}>
            {reason}
          </Text>
          <View style={s.actions}>
            <Action label="Call" primary onPress={() => void Linking.openURL(`tel:${c.to}`)} />
            <Action label="Let AI call" onPress={() => void aiCall(c)} />
            <Action label="Done" onPress={() => void done(c)} />
          </View>
        </View>
      ))}

      <View style={ui.surface}>
        <Text style={ui.label}>Calendar</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {days.map((d) => {
            const count = booked.filter((b) => b.date === d.key).length;
            const on = d.key === day;
            return (
              <Pressable key={d.key} onPress={() => setDay(d.key)} style={[s.day, on && s.dayOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={[ui.note, on && { color: colors.background }]}>{d.top}</Text>
                <Text style={[s.dayNum, on && { color: colors.background }]}>{d.date}</Text>
                <View style={[s.dot, { opacity: count ? 1 : 0 }, on && { backgroundColor: colors.background }]} />
              </Pressable>
            );
          })}
        </ScrollView>
        {onDay.map((b) => (
          <View key={b.id} style={s.slot}>
            <Text style={s.slotTime}>{b.time}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[ui.body, { color: colors.text }]}>{b.name}</Text>
              {!!(b.reason || b.phone) && <Text style={ui.note}>{[b.reason, b.phone].filter(Boolean).join(" · ")}</Text>}
            </View>
            <Pressable
              hitSlop={8}
              accessibilityRole="button"
              onPress={() => void Agent.workspaceUpdate(`bookings/${b.id}`, JSON.stringify({ status: "cancelled" })).then(() => bookings.reload())}
            >
              <Text style={[ui.note, { color: colors.danger }]}>Cancel</Text>
            </Pressable>
          </View>
        ))}
        {!onDay.length && <Text style={ui.note}>{takesBookings ? "Nothing booked this day." : "Nothing booked. Turn on Take bookings in Call features to let DialSonic book callers."}</Text>}
      </View>

      <View style={ui.surface}>
        <Text style={ui.label}>What DialSonic remembers</Text>
        {contacts.data
          .filter((c) => c.notes)
          .map((c) => (
            <View key={c.id} style={{ gap: 6, paddingVertical: 8 }}>
              <Text style={[ui.body, { color: colors.text, fontFamily: "Allo-SemiBold" }]}>+{c.id}</Text>
              {editing[c.id] !== undefined ? (
                <>
                  <TextInput
                    style={[ui.input, { minHeight: 80, textAlignVertical: "top" }]}
                    value={editing[c.id]}
                    onChangeText={(t) => setEditing((e) => ({ ...e, [c.id]: t }))}
                    multiline
                    accessibilityLabel={`Notes for ${c.id}`}
                  />
                  <View style={s.actions}>
                    <Action label="Save" primary onPress={() => void saveNote(c.id)} />
                    <Action label="Cancel" onPress={() => setEditing(({ [c.id]: _, ...rest }) => rest)} />
                  </View>
                </>
              ) : (
                <Pressable accessibilityRole="button" accessibilityHint="Edit note" onPress={() => setEditing((e) => ({ ...e, [c.id]: c.notes || "" }))}>
                  <Text style={ui.body}>{c.notes}</Text>
                </Pressable>
              )}
            </View>
          ))}
        {!contacts.data.some((c) => c.notes) && <Text style={ui.note}>Notes appear here as DialSonic learns about callers.</Text>}
      </View>
    </>
  );
}

function Action({ label, onPress, primary = false }: { label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.action, primary && s.actionPrimary, pressed && { opacity: 0.7 }]}>
      <Text style={[s.actionText, primary && { color: colors.background }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: "center", paddingVertical: 6 },
  heroCount: { color: colors.accent, fontFamily: "Display", fontSize: 64, lineHeight: 70 },
  card: { ...StyleSheet.flatten(ui.surface), borderLeftWidth: 3, gap: 6 },
  kind: { fontFamily: "Allo-SemiBold", fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase" },
  number: { color: colors.text, fontFamily: "Allo-SemiBold", fontSize: 18 },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  action: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: radius.pill, borderWidth: 0.75, borderColor: "#bdaab9", backgroundColor: "#332734" },
  actionPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  actionText: { color: colors.text, fontFamily: "Allo-SemiBold", fontSize: 13 },
  day: { width: 54, paddingVertical: 8, borderRadius: radius.box, alignItems: "center", gap: 2, backgroundColor: "#332734" },
  dayOn: { backgroundColor: colors.accent },
  dayNum: { color: colors.text, fontFamily: "Allo-Bold", fontSize: 18 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent },
  slot: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },
  slotTime: { color: colors.accent, fontFamily: "Allo-SemiBold", fontSize: 15, width: 48 },
});
