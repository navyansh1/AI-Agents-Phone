import React, { useEffect, useState } from "react";
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";

/** A soft light band that drifts across a gradient button every few seconds. The parent needs
 *  overflow "hidden" and a border radius. Off when the phone asks for reduced motion. */
export function Shine({ disabled = false }: { disabled?: boolean }) {
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(0);
  useEffect(() => {
    if (!width || disabled) return;
    progress.set(
      withRepeat(
        withSequence(
          withTiming(0, { duration: 0 }),
          withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
          withDelay(2600, withTiming(1, { duration: 0 })),
        ),
        -1,
        false,
        undefined,
        ReduceMotion.System,
      ),
    );
  }, [width, disabled, progress]);
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: -width * 0.6 + progress.value * width * 1.6 }, { skewX: "-18deg" }] }));
  return (
    <Animated.View pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}>
      {!!width && !disabled && (
        <Animated.View
          style={[
            band,
            { position: "absolute", top: 0, bottom: 0, width: width * 0.45, backgroundImage: "linear-gradient(90deg, #ffffff00 0%, #ffffff5c 50%, #ffffff00 100%)" },
          ]}
        />
      )}
    </Animated.View>
  );
}
