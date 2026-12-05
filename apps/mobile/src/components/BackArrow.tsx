import React from "react";
import { Pressable, View } from "react-native";
import { colors } from "../ui";

// Top-left back control shared by every inner screen.
export function BackArrow({
  onPress,
  label = "Back",
  inline = false,
}: {
  onPress: () => void;
  label?: string;
  /** In the page flow (above the title) instead of pinned to the top-left corner. */
  inline?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={12}
      onPress={onPress}
      style={({ pressed }) => ({
        position: inline ? "relative" : "absolute",
        left: inline ? -10 : 12,
        alignSelf: inline ? "flex-start" : undefined,
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ width: 20, height: 2, backgroundColor: colors.text }} />
      <View
        style={{
          position: "absolute",
          left: 12,
          width: 11,
          height: 11,
          borderLeftWidth: 2,
          borderBottomWidth: 2,
          borderColor: colors.text,
          transform: [{ rotate: "45deg" }],
        }}
      />
    </Pressable>
  );
}
