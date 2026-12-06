import React, { useEffect, useMemo, useState } from "react";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Chip, CountUp, Enter, Skeleton, Swap } from "../motion";
import { Link, router, useLocalSearchParams } from "expo-router";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Screen } from "../components/Screen";
import { BackArrow } from "../components/BackArrow";
import { PhoneInput } from "../components/PhoneInput";
import { FocusScrollView } from "../components/FocusScrollView";
import { preset, RangePicker, type Range } from "../components/RangePicker";
import { useToast } from "../components/Toast";
import { Badge } from "../components/Badge";
import { ForYou, needsYou } from "../components/ForYou";
import { serverReady } from "../server";
import { Agent } from "../agent";
import { Button, colors, InfoRow, ui, radius } from "../ui";
import { callCost, rupees, rupeesPerMinute } from "../pricing";
import { isOnline, makeCommand, metrics } from "../../../../packages/core";
import { useAccount } from "../account";
import { useContactNames } from "../contacts";
import { ConfirmSheet } from "../components/BottomSheet";
import {
  add,
  day,
  duration,
  headline,
  plain,
  pretty,
  query,
  unconnected,
  useLive,
  when,
  type Call,
  type Device,
  type Task,
} from "../workspace";

const stamp = () => Date.now();

// Native dashboard: reads the workspace through the APK's Workspace functions.
// Knowledge base, sheet campaigns and AI-app links stay on the web dashboard (/web).
const tabs = ["For you", "Calls", "Tasks", "Spend", "Phone"] as const;
type Tab = (typeof tabs)[number];

export default function Dashboard() {
  const { tab: initial } = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(initial && tabs.includes(initial) ? initial : "Calls");
  const [barWidth, setBarWidth] = useState(0);
  // Five equal segments inside 4 px padding with 4 px gaps.
  const segment = barWidth ? (barWidth - 8 - 4 * (tabs.length - 1)) / tabs.length : 0;
  const slide = useSharedValue(0);
  useEffect(() => {
    slide.value = withTiming(4 + tabs.indexOf(tab) * (segment + 4), { duration: 160, easing: Easing.out(Easing.cubic) });
  }, [tab, segment, slide]);
  const highlight = useAnimatedStyle(() => ({ transform: [{ translateX: slide.value }] }));
  const calls = useLive(() => query<Call>("calls", "createdAt", true, 500), [] as Call[]);
  const devices = useLive(() => query<Device>("devices", null, false, 20), [] as Device[]);
  const tasks = useLive(() => query<Task>("commands", "createdAt", true, 100), [] as Task[]);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([calls.reload(), devices.reload(), tasks.reload()]);
    setRefreshing(false);
  };
  const phone = devices.data.find(isOnline) || devices.data[0];
  const pending = tasks.data.filter((t) => t.status === "pending").length;
  const waiting = useMemo(() => needsYou(calls.data, stamp()).length, [calls.data]);
  const error = calls.error || devices.error || tasks.error;

  return (
    <Screen>
      <View style={s.header}>
        <BackArrow onPress={() => router.dismissTo("/")} />
        <Text accessibilityRole="header" style={[ui.title, { fontSize: 34, lineHeight: 42 }]}>
          Dashboard
        </Text>
      </View>
      {/* Online / Offline fades in whenever it changes. */}
      <Swap id={devices.loading ? "loading" : !phone ? "none" : isOnline(phone) ? "on" : "off"} style={s.status}>
        <View style={[s.dot, phone && isOnline(phone) && s.dotOn]} />
        <Text style={ui.note}>
          {devices.loading
            ? "Connecting…"
            : !phone
              ? "No phone in this workspace yet"
              : `${isOnline(phone) ? "Online" : "Offline"}${phone.activeCallId ? " · on a call" : ""}`}
        </Text>
      </Swap>
      <View
        style={s.tabs}
        accessibilityRole="tablist"
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* The peach highlight slides between tabs instead of jumping. */}
        <Animated.View pointerEvents="none" style={[s.tabHighlight, { width: segment }, highlight]} />
        {tabs.map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            onPress={() => setTab(t)}
            style={s.tab}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.tabText, tab === t && s.tabTextOn]}>
              {t}
              {t === "Tasks" && pending ? ` ${pending}` : ""}
              {t === "For you" && waiting ? ` ${waiting}` : ""}
            </Text>
          </Pressable>
        ))}
      </View>
      <FocusScrollView
        contentContainerStyle={[ui.page, { paddingTop: 8 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.accent}
            colors={[colors.background]}
            progressBackgroundColor={colors.accent}
          />
        }
      >
        {!!error && <Text style={[ui.note, { color: colors.danger }]}>{error}</Text>}
        <Swap id={tab} fast style={{ gap: 20 }}>
        {tab === "Calls" && <Calls calls={calls.data} loading={calls.loading} />}
        {tab === "Tasks" && (
          <Tasks tasks={tasks.data} phone={phone} onQueued={tasks.reload} />
        )}
        {tab === "For you" && <ForYou calls={calls.data} phone={phone} onChanged={calls.reload} />}
        {tab === "Spend" && <Spend calls={calls.data} />}
        {tab === "Phone" && (
          <Phones devices={devices.data} onChanged={() => (tasks.reload(), devices.reload())} />
        )}
        </Swap>
      </FocusScrollView>
    </Screen>
  );
}

const filters = [
  ["all", "All"],
  ["sms", "SMS sent"],
  ["inbound", "Incoming"],
  ["outbound", "Outgoing"],
  ["completed", "Completed"],
  ["unconnected", "Didn’t connect"],
] as const;

function Calls({ calls: all, loading }: { calls: Call[]; loading: boolean }) {
  const nameOf = useContactNames();
  const [range, setRange] = useState<Range>(() => preset("7"));
  const [filter, setFilter] = useState("all");
  // Texts are their own filter; every other view counts calls only.
  const inRange = useMemo(() => all.filter((c) => c.createdAt >= range.from && c.createdAt < range.to), [all, range]);
  const calls = useMemo(() => inRange.filter((c) => (filter === "sms") === (c.direction === "sms")), [inRange, filter]);
  const noun = filter === "sms" ? "texts" : "calls";
  const [search, setSearch] = useState("");
  // Render a page at a time so long histories scroll smoothly.
  const [limit, setLimit] = useState(40);
  const stats = metrics(inRange.filter((c) => c.direction !== "sms"));
  const shown = calls.filter(
    (c) =>
      (filter === "all" ||
        filter === "sms" ||
        c.direction === filter ||
        c.status === filter ||
        (filter === "unconnected" && unconnected.includes(c.status))) &&
      `${c.to} ${c.summary || ""} ${c.mission || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <>
      <RangePicker value={range} onChange={setRange} />
      <View style={s.strip}>
        <Stat label={"↗ Calls\nmade"} value={stats.outbound} />
        <Stat label={"↙ Calls\nreceived"} value={stats.inbound} />
        <Stat label={"✓ Talked\nthrough"} value={stats.completed} />
        <Stat label={"✕ Didn’t\nconnect"} value={stats.failed} />
      </View>
      <TextInput
        style={ui.input}
        value={search}
        onChangeText={setSearch}
        placeholder="Search number, summary or task"
        placeholderTextColor="#a8949f"
        accessibilityLabel="Search calls"
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {filters.map(([value, label]) => (
          <Pill key={value} label={label} on={filter === value} onPress={() => setFilter(value)} />
        ))}
      </ScrollView>
      {loading ? (
        <View style={{ gap: 12 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={72} />)}</View>
      ) : shown.length ? (
        <View style={ui.surface}>
          {shown.slice(0, limit).map((c, i) => (
            <Enter key={c.id} index={i}>
            <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: "/call", params: { id: c.id } })}
                style={({ pressed }) => [s.row, i > 0 && s.rowRule, pressed && { opacity: 0.7 }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.number}>
                    {c.direction === "sms" ? "SMS sent · " : c.direction === "inbound" ? "↙ " : "↗ "}
                    {nameOf(c.to) || pretty(c.to)}
                  </Text>
                  <Text numberOfLines={1} style={ui.note}>
                    {c.summary ? headline(c.summary) : c.direction === "outbound" && !c.probe ? plain(c.mission) : "No summary"}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Badge status={c.status} />
                  <Text style={ui.note}>
                    {duration(c.durationSeconds)} · {when(c.createdAt)}
                  </Text>
                </View>
              </Pressable>
            </Enter>
          ))}
        </View>
      ) : (
        <Text style={[ui.body, { textAlign: "center", marginTop: 24 }]}>
          {calls.length ? `No matching ${noun}` : filter === "sms" ? "No texts in this period" : "No calls in this period"}
        </Text>
      )}
      {shown.length > limit && (
        <Button label={`Show ${Math.min(40, shown.length - limit)} more`} onPress={() => setLimit(limit + 40)} />
      )}
      {calls.length > 0 && (
        <Text style={[ui.note, { textAlign: "center" }]}>
          {shown.length} of {calls.length} {noun}{all.length === 500 ? " · latest 500" : ""}
        </Text>
      )}
    </>
  );
}

function Tasks({
  tasks,
  phone,
  onQueued,
}: {
  tasks: Task[];
  phone?: Device;
  onQueued: () => void;
}) {
  const nameOf = useContactNames();
  const toast = useToast();
  // Settings changes and phone-control commands are plumbing, not tasks the owner gave.
  const calls = tasks.filter((t) => t.type === "call");
  const [to, setTo] = useState("");
  const [mission, setMission] = useState("");
  const [busy, setBusy] = useState(false);
  const queue = async () => {
    setBusy(true);
    try {
      if (!phone || !isOnline(phone)) throw new Error("The phone agent is offline. Start it from the home screen.");
      if (!phone.qualified) throw new Error("Finish the call audio test on this phone first.");
      // Owner-made tasks may call numbers that are not on the allowlist yet, as on the web and MCP.
      await add("commands", { ...makeCommand(phone.id, "call", to, mission), addToAllowlist: true, source: "app" });
      setTo("");
      setMission("");
      toast("Call queued.", "sent");
      onQueued();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <View style={ui.surface}>
        <Text style={ui.label}>New call task</Text>
        <PhoneInput label="Number to call" value={to} onChange={setTo} />
        <TextInput
          style={[ui.input, { minHeight: 96, textAlignVertical: "top" }]}
          value={mission}
          onChangeText={setMission}
          multiline
          maxLength={3000}
          placeholder="What should the AI do? e.g. Ask if the car battery is in stock and the price."
          placeholderTextColor="#a8949f"
          accessibilityLabel="Task for the AI"
        />
        <Button label={busy ? "Queuing…" : "Queue call"} primary disabled={busy || !to || !mission.trim()} onPress={queue} />
      </View>
      <Link href={serverReady ? "/campaign" : "/web?section=tasks"} asChild>
        <Button label="Import a sheet (Excel or CSV)" icon="tasks" leading />
      </Link>
      {calls.length ? (
        <View style={ui.surface}>
          {calls.map((t, i) => (
            <View key={t.id} style={[s.row, i > 0 && s.rowRule]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={2} style={s.number}>
                  {t.mission?.split(". Earlier conversation")[0] || "Call"}
                </Text>
                <Text style={ui.note}>
                  {nameOf(t.to) || pretty(t.to)} ·{" "}
                  {t.notBefore && t.status === "pending" ? `due ${when(t.notBefore)}` : when(t.createdAt)}
                </Text>
                {!!t.error && <Text style={[ui.note, { color: colors.danger }]}>{t.error}</Text>}
              </View>
              <Badge status={t.status} />
            </View>
          ))}
        </View>
      ) : (
        <Text style={[ui.body, { textAlign: "center" }]}>No tasks yet</Text>
      )}
    </>
  );
}

function Spend({ calls }: { calls: Call[] }) {
  const [range, setRange] = useState<Range>(() => preset("7"));
  const stats = useMemo(() => {
    const scoped = calls.filter((c) => c.direction !== "sms" && c.createdAt >= range.from && c.createdAt < range.to);
    const seconds = scoped.reduce((t, c) => t + (c.durationSeconds || 0), 0);
    const byDay = new Map<string, number>();
    const byKind = new Map<string, number>();
    // On-phone voice detection: share of call audio actually streamed to Gemini.
    let heard = 0,
      sent = 0;
    for (const c of scoped) {
      const cost = callCost(c.durationSeconds || 0);
      byDay.set(day(c.createdAt), (byDay.get(day(c.createdAt)) || 0) + cost);
      const kind = c.probe
        ? "Audio tests"
        : c.ownerCall
          ? "Your assistant calls"
          : c.direction === "inbound"
            ? "Incoming (receptionist)"
            : "Outgoing (tasks & campaigns)";
      byKind.set(kind, (byKind.get(kind) || 0) + cost);
      if (c.audioMs && c.audioSentMs != null) {
        heard += c.audioMs;
        sent += c.audioSentMs;
      }
    }
    const connected = scoped.filter((c) => (c.durationSeconds || 0) > 0).length;
    return {
      seconds,
      cost: callCost(seconds),
      connected,
      sentShare: heard ? Math.round((sent / heard) * 100) : null,
      byDay: [...byDay.entries()].reverse(),
      byKind: [...byKind.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [calls, range]);
  return (
    <>
      <RangePicker value={range} onChange={setRange} />
      <View style={s.grid}>
        <Metric label="Est. AI cost" value={rupees(stats.cost)} />
        <Metric label="Call minutes" value={Math.round(stats.seconds / 60)} />
        <Metric label="Avg per call" value={rupees(stats.connected ? stats.cost / stats.connected : 0)} />
        <Metric label="Audio sent to AI" value={stats.sentShare == null ? "—" : `${stats.sentShare}%`} />
      </View>
      <View style={ui.surface}>
        <Text style={ui.label}>By day</Text>
        {stats.byDay.length ? (
          stats.byDay.map(([d, v]) => (
            <InfoRow key={d} label={d} value={rupees(v)} />
          ))
        ) : (
          <Text style={ui.note}>No calls in this period</Text>
        )}
      </View>
      <View style={ui.surface}>
        <Text style={ui.label}>By kind of call</Text>
        {stats.byKind.map(([k, v]) => (
          <InfoRow key={k} label={k} value={rupees(v)} />
        ))}
        {!stats.byKind.length && <Text style={ui.note}>No calls in this period</Text>}
      </View>
      <Text style={[ui.note, { textAlign: "center" }]}>
        Gemini voice cost estimated at {rupees(rupeesPerMinute)} per call minute. Your SIM plan covers airtime.
      </Text>
    </>
  );
}

function Phones({ devices, onChanged }: { devices: Device[]; onChanged: () => void }) {
  const toast = useToast();
  const guest = useAccount().anonymous;
  const [stopping, setStopping] = useState<Device | null>(null);
  const stop = async (d: Device) => {
    try {
      await add("commands", makeCommand(d.id, "stop"));
      toast("Stop requested.");
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <>
      {devices.map((d) => (
        <View key={d.id} style={ui.surface}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={[ui.title, { flex: 1 }]} numberOfLines={1}>{d.label || d.name}</Text>
            <Badge status={isOnline(d) ? "online" : "offline"} />
          </View>
          <View>
            <InfoRow label="Battery" value={`${d.battery}% · ${d.charging ? "charging" : "on battery"}`} />
            <InfoRow label="Internet" value={d.internet ? "Connected" : "No internet"} />
            <InfoRow label="Call audio" value={d.qualified ? "Verified" : "Test required"} />
            <InfoRow label="Last seen" value={when(d.lastSeen)} />
          </View>
          {!!d.error && <Text style={[ui.note, { color: colors.danger }]}>{d.error}</Text>}
          <Rename device={d} onSaved={onChanged} />
          {isOnline(d) && <Button label="Stop agent" danger onPress={() => setStopping(d)} />}
        </View>
      ))}
      {!devices.length && <Text style={[ui.body, { textAlign: "center" }]}>No phone in this workspace yet</Text>}
      <ConfirmSheet
        visible={!!stopping}
        title="Stop the agent?"
        message="An AI call in progress will end."
        confirmLabel="Stop"
        onClose={() => setStopping(null)}
        onConfirm={() => stopping && void stop(stopping)}
      />
      {!guest && (
        <Link href="/web" asChild>
          <Button label="Open the web dashboard" icon="dashboard" leading />
        </Link>
      )}
    </>
  );
}

function Rename({ device, onSaved }: { device: Device; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState<string | null>(null);
  if (name === null) return <Button label="Rename" icon="device" leading onPress={() => setName(device.label || device.name)} />;
  const save = async () => {
    try {
      await Agent.workspaceUpdate(`devices/${device.id}`, JSON.stringify({ label: name.trim() }));
      toast("Renamed", "saved");
      setName(null);
      onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <TextInput
        style={ui.input}
        value={name}
        onChangeText={setName}
        autoFocus
        maxLength={40}
        placeholder={device.name}
        placeholderTextColor="#a8949f"
        accessibilityLabel="Phone name"
        onSubmitEditing={() => void save()}
      />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button label="Cancel" onPress={() => setName(null)} /></View>
        <View style={{ flex: 1 }}><Button label="Save" primary onPress={() => void save()} /></View>
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={{ alignItems: "center", gap: 2 }}>
      <CountUp style={s.statValue} value={value} />
      <Text style={[ui.note, { textAlign: "center" }]}>{label}</Text>
    </View>
  );
}
function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={s.metric}>
      <Text style={ui.note}>{label}</Text>
      <Text style={s.metricValue}>{typeof value === "number" ? value.toLocaleString("en-IN") : value}</Text>
    </View>
  );
}
function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Chip label={label} on={on} onPress={onPress} />;
}
const s = StyleSheet.create({
  header: { height: 64, marginTop: "14%", justifyContent: "center", alignItems: "center" },
  status: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: -8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  strip: { ...StyleSheet.flatten(ui.surface), flexDirection: "row", justifyContent: "space-around", paddingVertical: 12 },
  statValue: { color: colors.text, fontFamily: "Display", fontSize: 30, textAlign: "center" },
  dotOn: { backgroundColor: "#4ade80" },
  tabHighlight: { position: "absolute", top: 4, bottom: 4, left: 0, borderRadius: radius.pill, backgroundColor: colors.accent },
  tabs: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginVertical: 12,
    padding: 4,
    gap: 4,
    borderRadius: radius.pill,
    backgroundColor: "#332734",
    borderWidth: 0.75,
    borderColor: "#bdaab9",
  },
  tab: { flex: 1, alignItems: "center", paddingHorizontal: 4, paddingVertical: 8, borderRadius: radius.pill },
  tabText: { color: colors.text, fontFamily: "Allo-SemiBold", fontSize: 13 },
  tabTextOn: { color: colors.background },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { ...StyleSheet.flatten(ui.surface), flexBasis: "47%", flexGrow: 1, gap: 4 },
  metricValue: { color: colors.text, fontFamily: "Display", fontSize: 32 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  rowRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  number: { color: colors.text, fontFamily: "Allo-SemiBold", fontSize: 15 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 0.75,
    borderColor: "#bdaab9",
    backgroundColor: "#332734",
  },
  pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: "#201e24" },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.accent },
});
