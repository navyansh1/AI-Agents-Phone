import { useEffect, useState } from "react";
import { AppState } from "react-native";

// Continuous decoration (background video, button colour flow, glows) rests after IDLE_MS without a touch and
// wakes on the next touch or when the app comes back to the front. Saves battery and heat on a phone that's
// left open on a stand. Measurements in docs/PERFORMANCE.md.
export const IDLE_MS = 30_000;
const listeners = new Set<() => void>();

/** Root layout calls this for every touch start (responder capture, never claims the touch). */
export function noteTouch() {
  listeners.forEach((fn) => fn());
  return false;
}

/** False once the app has been untouched for IDLE_MS; true again on the next touch or return to the app. */
export function useAwake() {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let timer = setTimeout(() => setAwake(false), IDLE_MS);
    const wake = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setAwake(false), IDLE_MS);
      setAwake(true);
    };
    listeners.add(wake);
    // The timer may have run out while the app was away; coming back counts as activity.
    const sub = AppState.addEventListener("change", (s) => s === "active" && wake());
    return () => {
      clearTimeout(timer);
      listeners.delete(wake);
      sub.remove();
    };
  }, []);
  return awake;
}
