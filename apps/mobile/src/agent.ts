import { requireNativeModule } from "expo";
import { PermissionsAndroid, Platform } from "react-native";
export const Agent =
  Platform.OS === "android" ? requireNativeModule("PhoneAgent") : null;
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
