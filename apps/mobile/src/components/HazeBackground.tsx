import React, { useEffect, useState } from "react";
import {
  Animated,
  AppState,
  Easing,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useVideoPlayer, VideoView, type VideoPlayer } from "expo-video";
import { useReducedMotion } from "../useReducedMotion";

// The live background is the website's FeralUI flow pre-rendered to a 24 s, 20 fps, 720x1560 MP4 that plays forward
// then backward (assets/flow.mp4, docs/PERFORMANCE.md). ExoPlayer decodes it in hardware onto a SurfaceView, so no JS
// or WebView work happens per frame. It still rests after IDLE_MS without a touch and wakes on the next one.
const IDLE_MS = 30_000;
// Going idle eases the speed down to a stop and a touch eases it back up, so the motion never freezes or jumps.
const RAMP_MS = 1400;
const MIN_RATE = 0.08; // ExoPlayer needs a speed above 0
function rampRate(player: VideoPlayer, to: number, done?: () => void) {
  const from = player.playbackRate;
  const start = Date.now();
  const timer = setInterval(() => {
    const t = Math.min(1, (Date.now() - start) / RAMP_MS);
    player.playbackRate = from + (to - from) * (0.5 - Math.cos(Math.PI * t) / 2);
    if (t === 1) {
      clearInterval(timer);
      done?.();
    }
  }, 40);
  return () => clearInterval(timer);
}
/** Start a paused player at a crawl and ease it up to normal speed. */
function easeIn(player: VideoPlayer) {
  if (!player.playing) {
    player.playbackRate = MIN_RATE;
    player.play();
  }
  return rampRate(player, 1);
}
const touchListeners = new Set<() => void>();
/** Root layout calls this for every touch start (responder capture, never claims the touch). */
export function noteTouch() {
  touchListeners.forEach((fn) => fn());
  return false;
}
function useAwake() {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let timer = setTimeout(() => setAwake(false), IDLE_MS);
    const wake = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setAwake(false), IDLE_MS);
      setAwake(true);
    };
    touchListeners.add(wake);
    // Coming back to the app counts as activity too (the idle timer may have run out while it was away).
    const sub = AppState.addEventListener("change", (s) => s === "active" && wake());
    return () => {
      clearTimeout(timer);
      touchListeners.delete(wake);
      sub.remove();
    };
  }, []);
  return awake;
}

// Owner's FeralUI "Peach glow" (Sakura mist, Coral glaze, Ibis haze, Bellflower purple), tuned to the plum.
// `live` (root layout only) plays the flow video, dimmed for readability, paused in the background, under Reduce
// Motion and when idle. Sheets and the first frames use the native gradients.
export function HazeBackground({ live = false }: { live?: boolean }) {
  const [ready, setReady] = useState(false);
  const { width, height } = useWindowDimensions();
  const [phase] = useState(() => new Animated.Value(0));
  const [active, setActive] = useState(AppState.currentState === "active");
  const reduced = useReducedMotion();
  const awake = useAwake();
  const still = reduced || !active || (live && !awake);
  // Muted, no audio track and mixWithOthers: the player never takes audio focus from calls or music.
  const player = useVideoPlayer(live ? require("../../assets/flow.mp4") : null, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    p.keepScreenOnWhilePlaying = false;
  });
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!live) return;
    if (reduced || !active) {
      // Not visible (or no motion wanted): stop at once.
      player.pause();
      return;
    }
    if (!awake) return rampRate(player, MIN_RATE, () => player.pause());
    return easeIn(player);
  }, [live, reduced, active, awake, player]);
  useEffect(() => {
    // The native blobs rest once the video is showing.
    if (still || (live && ready)) {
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
  }, [still, phase, live, ready]);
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
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          allowsPictureInPicture={false}
          surfaceType="surfaceView"
          useExoShutter={false}
          importantForAccessibility="no-hide-descendants"
          onFirstFrameRender={() => setReady(true)}
        />
      )}
      {/* Dim veil: the flow is bright, text sits directly on it on several screens. */}
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: live ? "#241e2894" : "#100d1633" }]}
      />
    </View>
  );
}
