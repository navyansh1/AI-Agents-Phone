// Drawn mock-ups of the Android screens each setup step opens, with a pulsing ring on what to tap.
// Drawn rather than screenshotted so they stay sharp, match every phone and need no assets.
import React, { useEffect, useState } from "react";
import { Image, Text, View, type ViewStyle } from "react-native";
import RAnimated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
  Easing,
} from "react-native-reanimated";
import { colors, radius } from "../ui";
import { useReducedMotion } from "../useReducedMotion";
import { AppIcon } from "./AppIcon";

export type IllustrationKind = "permissions" | "dialer" | "battery" | "pairing" | "test" | "key";

const ink = "#2a2129";
const grey = "#7d6f78";
const paper = "#f7f1ec";
const ring = "#a0567f";
const appIcon = require("../../assets/icon.png");

/** Pulsing ring around the thing to tap. */
function Ring({ on = true, children, style }: { on?: boolean; children: React.ReactNode; style?: ViewStyle }) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!on || reduced) {
      pulse.set(0);
      return;
    }
    pulse.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(pulse);
  }, [on, reduced, pulse]);
  const glow = useAnimatedStyle(() => ({
    opacity: on ? 0.55 + pulse.value * 0.45 : 0,
    transform: [{ scale: 1 + pulse.value * 0.04 }],
  }));
  return (
    <View style={style}>
      {children}
      <RAnimated.View
        pointerEvents="none"
        style={[
          { position: "absolute", top: -4, bottom: -4, left: -4, right: -4, borderRadius: radius.box, borderWidth: 2, borderColor: ring },
          glow,
        ]}
      />
    </View>
  );
}

/** Cycles 0…n-1 so multi-step pictures light up each step in turn. */
function useCycle(n: number, ms = 1500) {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced || n < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), ms);
    return () => clearInterval(t);
  }, [n, ms, reduced]);
  return reduced ? n - 1 : i;
}

const T = ({ children, bold, small, color = ink, center }: { children: React.ReactNode; bold?: boolean; small?: boolean; color?: string; center?: boolean }) => (
  <Text
    style={{
      color,
      fontSize: small ? 11 : 13,
      lineHeight: small ? 15 : 18,
      fontFamily: bold ? "Allo-SemiBold" : "Allo",
      textAlign: center ? "center" : "left",
    }}
  >
    {children}
  </Text>
);

function Pill({ label, hot, filled }: { label: string; hot?: boolean; filled?: boolean }) {
  return (
    <Ring on={!!hot} style={{ flex: 1 }}>
      <View
        style={{
          paddingVertical: 9,
          borderRadius: radius.pill,
          alignItems: "center",
          backgroundColor: filled ? "#3d2f3c" : "#ece3dd",
        }}
      >
        <T bold color={filled ? paper : ink}>
          {label}
        </T>
      </View>
    </Ring>
  );
}

function Radio({ label, on, icon }: { label: string; on?: boolean; icon?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
      <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2, borderColor: on ? "#3d2f3c" : grey, alignItems: "center", justifyContent: "center" }}>
        {on && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: "#3d2f3c" }} />}
      </View>
      {icon ? (
        <Image source={appIcon} style={{ width: 22, height: 22, borderRadius: 6 }} />
      ) : (
        <View style={{ width: 22, height: 22, borderRadius: 6, backgroundColor: "#9bbf9a" }} />
      )}
      <T>{label}</T>
    </View>
  );
}

function Dialog({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: paper, borderRadius: radius.box, padding: 16, gap: 12 }}>
      <View style={{ alignItems: "center", gap: 6 }}>
        <Image source={appIcon} style={{ width: 30, height: 30, borderRadius: 8 }} />
        <T bold center>
          {title}
        </T>
        {!!note && (
          <T small center color={grey}>
            {note}
          </T>
        )}
      </View>
      {children}
    </View>
  );
}

function Num({ n, on }: { n: number; on: boolean }) {
  return (
    <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: on ? ring : "#d9cdd0", alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: paper, fontSize: 11, fontFamily: "Allo-SemiBold" }}>{n}</Text>
    </View>
  );
}

function Row({ n, on, children }: { n: number; on: boolean; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Num n={n} on={on} />
      <Ring on={on} style={{ flex: 1 }}>
        <View style={{ backgroundColor: paper, borderRadius: radius.box, paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8 }}>
          {children}
        </View>
      </Ring>
    </View>
  );
}

function Toggle() {
  return (
    <View style={{ width: 34, height: 20, borderRadius: 10, backgroundColor: "#3d2f3c", padding: 3, alignItems: "flex-end" }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: paper }} />
    </View>
  );
}

function Bubble({ me, children }: { me?: boolean; children: React.ReactNode }) {
  return (
    <View
      style={{
        alignSelf: me ? "flex-end" : "flex-start",
        backgroundColor: me ? "#3d2f3c" : "#ece3dd",
        borderRadius: radius.box,
        paddingHorizontal: 12,
        paddingVertical: 7,
      }}
    >
      <T color={me ? paper : ink}>{children}</T>
    </View>
  );
}

export function Illustration({ kind }: { kind: IllustrationKind }) {
  const step = useCycle(kind === "pairing" || kind === "key" ? 3 : 1);
  let body: React.ReactNode;
  switch (kind) {
    case "permissions":
      body = (
        <Dialog title="Allow DialSonic to make and manage phone calls?">
          <View style={{ gap: 8 }}>
            <Pill label="Allow" hot />
            <Pill label="Don't allow" />
          </View>
        </Dialog>
      );
      break;
    case "dialer":
      body = (
        <Dialog title="Set DialSonic as your default phone app?">
          <View>
            <Radio label="DialSonic" on icon />
            <Radio label="Phone" />
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pill label="Cancel" />
            <Pill label="Set as default" hot filled />
          </View>
        </Dialog>
      );
      break;
    case "battery":
      body = (
        <Dialog title="Let DialSonic always run in background?" note="Same as Battery → Unrestricted">
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pill label="Deny" />
            <Pill label="Allow" hot filled />
          </View>
        </Dialog>
      );
      break;
    case "pairing":
      body = (
        <View style={{ gap: 10 }}>
          <Row n={1} on={step === 0}>
            <View style={{ flex: 1 }}>
              <T bold>Wireless debugging</T>
            </View>
            <Toggle />
          </Row>
          <Row n={2} on={step === 1}>
            <T bold>Pair device with pairing code</T>
          </Row>
          <Row n={3} on={step === 2}>
            <Image source={appIcon} style={{ width: 20, height: 20, borderRadius: 5 }} />
            <View style={{ flex: 1 }}>
              <T small color={grey}>
                DialSonic · Enter code
              </T>
              <T bold>4 8 2 9 1 3</T>
            </View>
            <Text style={{ color: ring, fontSize: 16 }}>➤</Text>
          </Row>
        </View>
      );
      break;
    case "key":
      body = (
        <View style={{ gap: 10 }}>
          <Row n={1} on={step === 0}>
            <View style={{ flex: 1 }}>
              <T small color={grey}>
                Google AI Studio
              </T>
              <T bold>Create API key</T>
            </View>
          </Row>
          <Row n={2} on={step === 1}>
            <View style={{ flex: 1 }}>
              <T bold>AIza••••••••••••</T>
            </View>
            <T small bold color={ring}>
              Copy
            </T>
          </Row>
          <Row n={3} on={step === 2}>
            <View style={{ flex: 1 }}>
              <T bold>Paste it here</T>
            </View>
            <T small bold color={ring}>
              Paste
            </T>
          </Row>
        </View>
      );
      break;
    case "test":
      body = (
        <View style={{ backgroundColor: paper, borderRadius: radius.box, padding: 16, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Image source={appIcon} style={{ width: 30, height: 30, borderRadius: 8 }} />
            <View style={{ flex: 1 }}>
              <T bold>DialSonic</T>
              <T small color={grey}>
                Calling you…
              </T>
            </View>
            <AppIcon name="phone" size={22} tintColor="#4a9a62" />
          </View>
          <Bubble>Say “mango”</Bubble>
          <Bubble me>Mango</Bubble>
          <Ring style={{ alignSelf: "flex-start" }}>
            <Bubble>I heard “mango” ✓</Bubble>
          </Ring>
        </View>
      );
      break;
  }
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={labels[kind]}
      style={{
        backgroundColor: "#ffffff14",
        borderColor: colors.border,
        borderWidth: 0.75,
        borderRadius: radius.box + 8,
        padding: 12,
      }}
    >
      {body}
    </View>
  );
}

const labels: Record<IllustrationKind, string> = {
  permissions: "Android asks to allow phone calls. Tap Allow.",
  dialer: "Android asks for the default phone app. Pick DialSonic, then Set as default.",
  battery: "Android asks to let DialSonic run in the background. Tap Allow.",
  pairing: "Turn on Wireless debugging, tap Pair device with pairing code, then type the code into the DialSonic notification.",
  key: "In Google AI Studio tap Create API key, copy it, then paste it here.",
  test: "DialSonic calls you and asks you to say mango.",
};
