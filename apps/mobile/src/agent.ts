import { requireOptionalNativeModule } from "expo";
import { PermissionsAndroid, Platform } from "react-native";
const nativeAgent =
  Platform.OS === "android" ? requireOptionalNativeModule("PhoneAgent") : null;
export const isDevicePreview = !nativeAgent;
const unavailable = async () => {
  throw new Error(
    "UI preview only. Calling and device setup need the Linekeeper APK.",
  );
};
export const Agent = nativeAgent || {
  settings: async () => "{}",
  status: async () =>
    JSON.stringify({
      model: "Expo Go · UI preview",
      message: "Preview only. SIM calling needs the Linekeeper APK.",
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
};
export const runtimePermissions = [
  {
    permission: PermissionsAndroid.PERMISSIONS.CALL_PHONE,
    label: "Phone calls",
    reason: "Place calls using the selected SIM.",
  },
  {
    permission: PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
    label: "Phone state",
    reason: "Check SIM accounts and follow call state.",
  },
  {
    permission: PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    label: "Microphone",
    reason:
      "Enable the phone audio setup. Cellular audio still requires the ADB helper.",
  },
  ...(Number(Platform.Version) >= 33
    ? [
        {
          permission: PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          label: "Notifications",
          reason: "Show incoming calls, agent status and recovery reminders.",
        },
      ]
    : []),
];
