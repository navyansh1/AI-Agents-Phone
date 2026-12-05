import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors, radius } from "../ui";
import { unconnected } from "../workspace";

// Call, task and phone status: cream when it went well, rose outline when it didn't.
export function Badge({ status }: { status: string }) {
  const good = ["completed", "online", "active", "claimed", "ready"].includes(status);
  const bad = unconnected.includes(status) || status === "offline";
  return (
    <View style={[s.badge, good && s.good, bad && s.bad]}>
      <Text style={[s.text, good && { color: colors.background }, bad && { color: colors.danger }]}>
        {status.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase())}
      </Text>
    </View>
  );
}
const s = StyleSheet.create({
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, borderWidth: 0.75, borderColor: colors.border },
  good: { backgroundColor: colors.accent, borderColor: colors.accent },
  bad: { borderColor: "#68463e" },
  text: { color: colors.muted, fontFamily: "Allo-SemiBold", fontSize: 11 },
});
