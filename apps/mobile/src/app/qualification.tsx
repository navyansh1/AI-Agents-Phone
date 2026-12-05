import React, { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { Agent, isDevicePreview } from "../agent";
import { Button, colors, ui } from "../ui";
import { ReachablePage } from "../components/ReachablePage";
import { FeedbackSheet } from "../components/BottomSheet";
import { PhoneInput } from "../components/PhoneInput";
import { useToast } from "../components/Toast";
import { playSound } from "../sound";

// Three steps: audio helper ready → DialSonic calls you → you say whether it worked.
// "Yes" records the two-way audio check the phone needs before it calls anyone else.
export default function TestCall() {
  const toast = useToast();
  const [number, setNumber] = useState("+919884116525");
  const [status, setStatus] = useState<any>({});
  const [helper, setHelper] = useState("");
  const [phase, setPhase] = useState<"ready" | "calling" | "ask" | "passed" | "failed">("ready");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // Only ask "did it work?" once a call really happened; a dial error shows instead.
  const placed = useRef({ at: 0, seen: false });

  useEffect(() => {
    // Default to the owner's number saved during setup.
    void Agent.settings()
      .then((json: string) => {
        const n = JSON.parse(json).humanNumber;
        if (n) setNumber(n);
      })
      .catch(() => {});
  }, []);
  useFocusEffect(
    useCallback(() => {
      const check = async () => {
        const next = JSON.parse(await Agent.status());
        setStatus(next);
        setHelper(await Agent.helperState().catch(() => "unpaired"));
        const call = placed.current;
        if (next.callActive) call.seen = true;
        setPhase((p) => {
          if (p !== "calling") return p;
          if (call.seen && !next.callActive) return "ask";
          if (!call.seen && Date.now() - call.at > 45_000) {
            setMessage(next.message || "The call did not start.");
            return "ready";
          }
          return p;
        });
      };
      void check().catch(() => {});
      const timer = setInterval(() => void check().catch(() => {}), 2000);
      return () => clearInterval(timer);
    }, []),
  );

  const helperReady = helper === "ready";
  const call = async () => {
    setBusy(true);
    try {
      if (!/^\+[1-9]\d{7,14}$/.test(number)) throw new Error("Enter the number to call.");
      if (!status.service) {
        await Agent.start();
        await new Promise((r) => setTimeout(r, 2500));
      }
      await Agent.placeProbeCall(number);
      placed.current = { at: Date.now(), seen: false };
      setPhase("calling");
      toast("Calling you now. Answer and say something.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const answer = async (worked: boolean) => {
    if (!worked) return setPhase("failed");
    setBusy(true);
    try {
      await Agent.qualify(true, true);
      setPhase("passed");
      playSound("passed");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ReachablePage title="Test call">
      {isDevicePreview && <Text style={ui.note}>Preview · calls disabled</Text>}

      <Step n={1} title="Audio helper" done={helperReady}>
        {helperReady ? (
          <Text style={ui.note}>Ready. DialSonic starts it by itself.</Text>
        ) : (
          <>
            <Text style={ui.note}>
              One-time pairing over Wireless debugging so the AI can hear and speak on SIM calls.
            </Text>
            <Button
              label="Pair audio helper"
              disabled={busy || isDevicePreview}
              onPress={() =>
                void Agent.startPairing()
                  .then(() => toast("Tap “Pair device with pairing code”, then type the code in the DialSonic notification."))
                  .catch((e: Error) => setMessage(e.message))
              }
            />
          </>
        )}
      </Step>

      <Step n={2} title="DialSonic calls you" done={phase === "ask" || phase === "passed"}>
        {phase === "calling" ? (
          <View style={{ alignItems: "center", gap: 10, paddingVertical: 8 }}>
            <ActivityIndicator color={colors.accent} />
            <Text style={[ui.body, { textAlign: "center" }]}>
              {status.callActive ? "On the call. Talk to the AI, then hang up." : "Dialling…"}
            </Text>
          </View>
        ) : (
          <>
            <PhoneInput label="Your number" value={number} onChange={setNumber} />
            <Button
              label={busy ? "Starting…" : "Call me now"}
              primary
              disabled={busy || isDevicePreview || !helperReady || Boolean(status.callActive)}
              onPress={() => void call()}
            />
          </>
        )}
      </Step>

      <Step n={3} title="Did it work?" done={phase === "passed"}>
        {phase === "passed" ? (
          <>
            <Text style={[ui.body, { color: colors.accent }]}>
              Audio verified. DialSonic can now answer and make calls on its own.
            </Text>
            <Button label="Done" primary onPress={() => router.dismissTo("/")} />
          </>
        ) : phase === "failed" ? (
          <>
            <Text style={ui.note}>
              Check that the audio helper shows Ready, the phone has internet, and Gemini credit is available
              (Dashboard → Calls shows the error). Then try again.
            </Text>
            <Button label="Try again" onPress={() => setPhase("ready")} />
          </>
        ) : (
          <>
            <Text style={ui.note}>
              Yes means you heard the AI clearly and it understood you.
            </Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Button label="Yes, it worked" primary disabled={busy || phase !== "ask"} onPress={() => void answer(true)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="No" disabled={busy || phase !== "ask"} onPress={() => void answer(false)} />
              </View>
            </View>
          </>
        )}
      </Step>
      <FeedbackSheet message={message} onClose={() => setMessage("")} />
    </ReachablePage>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <View style={[ui.surface, { gap: 12 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: done ? colors.accent : "transparent",
            borderWidth: 1,
            borderColor: done ? colors.accent : "#bdaab9",
          }}
        >
          <Text style={{ color: done ? colors.background : colors.text, fontFamily: "Allo-SemiBold", fontSize: 13 }}>
            {done ? "✓" : n}
          </Text>
        </View>
        <Text style={ui.label}>{title}</Text>
      </View>
      {children}
    </View>
  );
}
