import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  AppState,
  Easing,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import { useReducedMotion } from "../useReducedMotion";
import { FLOW_HTML } from "../flowHtml";

// Owner's FeralUI "Peach glow" (Sakura mist, Coral glaze, Ibis haze, Bellflower purple), tuned to the plum.
// `live` (root layout only) runs the website's exact flow engine in one WebView, dimmed for readability,
// paused in the background and under Reduce Motion. Sheets and the first frames use the native gradients.
export function HazeBackground({ live = false }: { live?: boolean }) {
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  const [ready, setReady] = useState(false);
  const [fade] = useState(() => new Animated.Value(0));
  const { width, height } = useWindowDimensions();
  const [phase] = useState(() => new Animated.Value(0));
  const [active, setActive] = useState(AppState.currentState === "active");
  const reduced = useReducedMotion();
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    // Tell the flow page to pause or resume; the native blobs rest once it is showing.
    web.current?.injectJavaScript(`window.setPaused&&window.setPaused(${reduced || !active});true;`);
    if (reduced || !active || (live && ready)) {
      phase.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(phase, {
          toValue: 1,
          duration: 2500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(phase, {
          toValue: 0,
          duration: 2500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, reduced, phase, live, ready]);
  const size = Math.max(width * 1.7, height * 0.85);
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={[
        StyleSheet.absoluteFill,
        {
          overflow: "hidden",
          backgroundColor: "#281e2a",
          backgroundImage:
            "linear-gradient(155deg, #5c3a48 0%, #7a4550 42%, #36243f 100%)",
        },
      ]}
    >
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          top: -size * 0.35,
          left: -size * 0.32,
          backgroundImage:
            "radial-gradient(circle, #F7B48E80 0%, #E0747878 38%, transparent 72%)",
          opacity: phase.interpolate({
            inputRange: [0, 1],
            outputRange: [0.62, 0.82],
          }),
          transform: [
            {
              translateX: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [-90, 100],
              }),
            },
            {
              translateY: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [45, -55],
              }),
            },
          ],
        }}
      />
      <Animated.View
        style={{
          position: "absolute",
          width: size,
          height: size,
          bottom: -size * 0.25,
          right: -size * 0.3,
          backgroundImage:
            "radial-gradient(circle, #8E3F6Ecc 0%, #E0747866 40%, transparent 74%)",
          opacity: 0.72,
          transform: [
            {
              translateX: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [45, -70],
              }),
            },
            {
              translateY: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [-55, 60],
              }),
            },
            {
              scale: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1.18],
              }),
            },
          ],
        }}
      />
      {live && (
        <Animated.View importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { opacity: fade }]}>
          <WebView
            ref={web}
            source={{ html: FLOW_HTML }}
            originWhitelist={["*"]}
            style={{ flex: 1, backgroundColor: "transparent" }}
            containerStyle={{ backgroundColor: "transparent" }}
            scrollEnabled={false}
            overScrollMode="never"
            setSupportMultipleWindows={false}
            androidLayerType="hardware"
            cacheEnabled={false}
            onLoadEnd={() => {
              web.current?.injectJavaScript(`window.setPaused&&window.setPaused(${reduced || !active});true;`);
              setReady(true);
              Animated.timing(fade, { toValue: 1, duration: 900, useNativeDriver: true }).start();
            }}
          />
        </Animated.View>
      )}
      {/* Dim veil: the flow is bright, text sits directly on it on several screens. */}
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: live ? "#241e2894" : "#100d1633" }]}
      />
    </View>
  );
}
