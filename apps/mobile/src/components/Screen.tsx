import React from "react";
import { View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Applies safe-area padding from context on the first frame; the native SafeAreaView
// briefly renders with zero insets, flashing content under the camera cutout.
export function Screen({ style, ...props }: ViewProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      {...props}
      style={[
        { flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom },
        style,
      ]}
    />
  );
}
