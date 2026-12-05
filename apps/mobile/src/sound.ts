// Short UI sounds, reused from Refero (zen-pack CC0 files from uisfx.com). Kept sparse: only
// moments that matter make a sound; taps, tabs and toggles stay silent and use haptics.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";

const SOUNDS = {
  /** A call was queued or a campaign started. */
  sent: require("../assets/sounds/check.mp3"),
  /** Something was saved (knowledge base, notes). */
  saved: require("../assets/sounds/success.mp3"),
  /** An AI app was connected. */
  connected: require("../assets/sounds/reward.mp3"),
  /** The test call passed. */
  passed: require("../assets/sounds/level-up.mp3"),
  /** Ask DialSonic replied. Quietest of the set. */
  reply: require("../assets/sounds/select.mp3"),
  /** Something failed. */
  error: require("../assets/sounds/warning.mp3"),
} as const;
export type SoundName = keyof typeof SOUNDS;

// Players are created once and reused; recreating per play leaks natively.
const players = new Map<SoundName, AudioPlayer>();
let ready = false;

export function playSound(name: SoundName) {
  try {
    if (!ready) {
      ready = true;
      // Respect the phone's silent mode and never take over call audio.
      void setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" }).catch(() => {});
    }
    let player = players.get(name);
    if (!player) {
      player = createAudioPlayer(SOUNDS[name]);
      player.volume = name === "reply" ? 0.35 : 0.6;
      players.set(name, player);
    }
    void player.seekTo(0).then(() => player!.play()).catch(() => {});
  } catch {
    // Sound is decoration; never let it break an action.
  }
}
