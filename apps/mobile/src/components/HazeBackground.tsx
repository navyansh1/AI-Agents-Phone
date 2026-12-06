import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { useAwake } from "../idle";

// The live background is the website's FeralUI flow pre-rendered to a 24 s, 30 fps, 720x1560 MP4 that plays forward
// then backward (assets/flow.mp4, docs/PERFORMANCE.md). ExoPlayer decodes it in hardware onto a SurfaceView, so no JS
// or WebView work happens per frame. It rests when idle (src/idle.ts): the speed eases down to a stop, and the next
// touch eases it back up, so the motion never freezes or jumps.
//
// The player only exists while the app is on screen. Going to the background releases it (decoder and memory freed)
// and coming back creates a fresh one at the saved position. A paused player kept alive for long broke on resume
// (decoder taken back by Android, "Unexpected runtime error"), and poking the broken player flooded Android with
// thousands of state updates (lag, 6 Dec). ExoPlayer's own advice is to release in the background and recreate.
const FLOW = require("../../assets/flow.mp4");
const RAMP_MS = 1400;
const MIN_RATE = 0.08; // ExoPlayer needs a speed above 0
const RETRY_MS = 4000;
const MAX_FAILS = 3;
/** Where the loop was when the last player went away, so the next one continues from there. */
let resumeAt = 0;

/** Eases the playback speed to `to`; stops touching the player the moment it isn't healthy. */
function rampRate(player: VideoPlayer, to: number, done?: () => void) {
  const from = player.playbackRate;
  const start = Date.now();
  const timer = setInterval(() => {
    if (player.status === "error") return clearInterval(timer);
    const t = Math.min(1, (Date.now() - start) / RAMP_MS);
    player.playbackRate = Math.max(MIN_RATE, from + (to - from) * (0.5 - Math.cos(Math.PI * t) / 2));
    if (t === 1) {
      clearInterval(timer);
      done?.();
    }
  }, 40);
  return () => clearInterval(timer);
}
/** Start a paused player at a crawl and ease it up to normal speed. */
function easeIn(player: VideoPlayer) {
  if (player.status === "error") return;
  if (!player.playing) {
    player.playbackRate = MIN_RATE;
    player.play();
  }
  return rampRate(player, 1);
}

/** One player for one stay on screen. Mounted only while the app is in front; unmounting releases it. */
function FlowVideo({ moving, onFirstFrame, onFail }: { moving: boolean; onFirstFrame: () => void; onFail: () => void }) {
  // Muted, no audio track and mixWithOthers: the player never takes audio focus from calls or music.
  const player = useVideoPlayer(FLOW, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = "mixWithOthers";
    p.keepScreenOnWhilePlaying = false;
    p.timeUpdateEventInterval = 1;
    p.currentTime = resumeAt;
  });
  useEffect(() => {
    const time = player.addListener("timeUpdate", ({ currentTime }) => {
      resumeAt = currentTime;
    });
    // A failed player is never touched again: the parent drops it and may try a fresh one.
    const status = player.addListener("statusChange", ({ status }) => {
      if (status === "error") onFail();
    });
    return () => {
      time.remove();
      status.remove();
    };
  }, [player, onFail]);
  useEffect(() => {
    if (!moving) return rampRate(player, MIN_RATE, () => player.pause());
    return easeIn(player);
  }, [moving, player]);
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      allowsPictureInPicture={false}
      surfaceType="surfaceView"
      useExoShutter={false}
      importantForAccessibility="no-hide-descendants"
      onFirstFrameRender={onFirstFrame}
    />
  );
}

// Owner's FeralUI "Peach glow" (Sakura mist, Coral glaze, Ibis haze, Bellflower purple), tuned to the plum.
// `live` (root layout only) plays the flow video, dimmed for readability. Sheets, the moments before the first video
// frame, Reduce Motion and a failed player all fall back to the native gradients.
export function HazeBackground({ live = false }: { live?: boolean }) {
  const [ready, setReady] = useState(false);
  const { width, height } = useWindowDimensions();
  const [phase] = useState(() => new Animated.Value(0));
  const [active, setActive] = useState(AppState.currentState === "active");
  const reduced = useReducedMotion();
  const awake = useAwake();
  const still = reduced || !active || !awake;
  // Each failure drops the player; a fresh one is tried after RETRY_MS, up to MAX_FAILS, then the gradient stays.
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const fails = useRef(0);
  const onFirstFrame = useCallback(() => {
    fails.current = 0;
    setReady(true);
  }, []);
  const onFail = useCallback(() => {
    setReady(false);
    setFailed(true);
  }, []);
  useEffect(() => {
    if (!failed) return;
    fails.current += 1;
    if (fails.current >= MAX_FAILS) return;
    const retry = setTimeout(() => {
      setFailed(false);
      setAttempt((n) => n + 1);
    }, RETRY_MS);
    return () => clearTimeout(retry);
  }, [failed]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      const front = state === "active";
      setActive(front);
      // The next stay on screen starts with a fresh player and the gradient until its first frame.
      if (!front) setReady(false);
    });
    return () => subscription.remove();
  }, []);
  const showVideo = live && active && !reduced && !failed;
  useEffect(() => {
    // The native blobs rest once the video is showing.
    if (still || (showVideo && ready)) {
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
  }, [still, phase, showVideo, ready]);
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
      {showVideo && <FlowVideo key={attempt} moving={awake} onFirstFrame={onFirstFrame} onFail={onFail} />}
      {/* Dim veil: the flow is bright, text sits directly on it on several screens. */}
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: live ? "#241e2894" : "#100d1633" }]}
      />
    </View>
  );
}
