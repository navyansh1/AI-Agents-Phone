import React from "react";
import { Text, View } from "react-native";
import { ui } from "../ui";
import { ReachablePage } from "../components/ReachablePage";

const sections: [string, string][] = [
  [
    "Privacy policy",
    "Linekeeper is a personal tool operated by its owner on their own phone. It processes call audio, transcripts, phone numbers, contacts you choose to use, and task details only to answer and place calls you configure.",
  ],
  [
    "What leaves the phone",
    "Call audio is streamed to Google Gemini to generate replies. Call records, transcripts, summaries and device status are stored in the owner's private Firebase workspace. Nothing is sold or shared for advertising.",
  ],
  [
    "Stored on the phone",
    "Workspace credentials and the Gemini key are encrypted with Android Keystore and never included in updates or source code.",
  ],
  [
    "Callers",
    "The assistant identifies itself as an AI assistant. Callers can ask for a human or to opt out of future calls; opt-outs are honoured automatically.",
  ],
  [
    "Retention & deletion",
    "The owner can delete calls and transcripts from the dashboard at any time. Contact navygeeks.in to request deletion of data about you.",
  ],
  [
    "Terms of use",
    "Linekeeper is provided as is, without warranty. You are responsible for complying with local telecom, recording-consent and telemarketing rules (including India's TRAI/DND regulations), for the numbers you call, and for carrier and API costs.",
  ],
  [
    "Acceptable use",
    "Do not use Linekeeper for spam, fraud, harassment, impersonation or emergency services. Calling limits, hours and an allowlist are enforced on the device.",
  ],
];

export default function LegalScreen() {
  return (
    <ReachablePage title="Privacy & terms">
      {sections.map(([title, body]) => (
        <View key={title} style={{ gap: 6 }}>
          <Text style={ui.heading}>{title}</Text>
          <Text style={ui.body}>{body}</Text>
        </View>
      ))}
      <Text style={ui.note}>NavyGeeks · navygeeks.in · December 2026</Text>
    </ReachablePage>
  );
}
