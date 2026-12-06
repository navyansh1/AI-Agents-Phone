import { requireOptionalNativeModule } from "expo";
import { PermissionsAndroid, Platform } from "react-native";
const nativeAgent =
  Platform.OS === "android" ? requireOptionalNativeModule("PhoneAgent") : null;
export const isDevicePreview = !nativeAgent;
const unavailable = async () => {
  throw new Error(
    "UI preview only. Calling and device setup need the DialSonic APK.",
  );
};
export const Agent = nativeAgent || {
  settings: async () => "{}",
  account: async () => JSON.stringify({ signedIn: false, anonymous: false, email: "" }),
  signIn: unavailable,
  signUp: unavailable,
  signInAnonymously: unavailable,
  status: async () =>
    JSON.stringify({
      model: "Expo Go · UI preview",
      message: "Preview only. SIM calling needs the DialSonic APK.",
    }),
  configure: unavailable,
  start: unavailable,
  stop: unavailable,
  qualify: unavailable,
  probe: unavailable,
  placeProbeCall: unavailable,
  requestDialer: unavailable,
  batterySettings: unavailable,
  fullScreenSettings: unavailable,
  notificationSettings: unavailable,
  helperState: async () => "unpaired",
  startPairing: unavailable,
  phoneControl: async () => false,
  setPhoneControl: unavailable,
  workspaceQuery: async () => "[]",
  workspaceGet: async () => "null",
  workspaceAdd: unavailable,
  workspaceUpdate: unavailable,
  workspaceDelete: unavailable,
  startHelper: unavailable,
};
const P = PermissionsAndroid.PERMISSIONS;
// Requested together once so the owner never has to revisit permissions.
export const runtimePermissions = [
  {
    permission: P.CALL_PHONE,
    label: "Phone calls",
    reason: "Place calls using the selected SIM.",
  },
  {
    permission: P.READ_PHONE_STATE,
    label: "Phone state",
    reason: "Check SIM accounts and follow call state.",
  },
  {
    permission: P.READ_PHONE_NUMBERS,
    label: "Phone number",
    reason: "Identify this phone's own number.",
  },
  {
    permission: P.ANSWER_PHONE_CALLS,
    label: "Answer calls",
    reason: "Answer incoming calls while locked.",
  },
  {
    permission: P.READ_CALL_LOG,
    label: "Call log",
    reason: "Show and sync call history.",
  },
  {
    permission: P.READ_CONTACTS,
    label: "Contacts",
    reason: "Recognise callers you choose to screen or forward.",
  },
  {
    permission: P.SEND_SMS,
    label: "Send SMS",
    reason: "Send call summaries or follow-ups when asked.",
  },
  {
    permission: P.RECEIVE_SMS,
    label: "Receive SMS",
    reason: "React to messages for tasks you set up.",
  },
  {
    permission: P.RECORD_AUDIO,
    label: "Microphone",
    reason: "Phone audio setup. Cellular audio uses the shell helper.",
  },
  {
    permission: P.ACCESS_FINE_LOCATION,
    label: "Location",
    reason: "Find nearby businesses for calling tasks.",
  },
  ...(Number(Platform.Version) >= 33
    ? [
        {
          permission: P.POST_NOTIFICATIONS,
          label: "Notifications",
          reason: "Show incoming calls, agent status and recovery reminders.",
        },
      ]
    : []),
];
