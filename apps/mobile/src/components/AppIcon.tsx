import React from "react";
import { Image } from "react-native";
const assets = {
  phone: require("../../assets/icons/phone.png"),
  settings: require("../../assets/icons/settings.png"),
  device: require("../../assets/icons/device.png"),
  workspace: require("../../assets/icons/workspace.png"),
  shield: require("../../assets/icons/shield.png"),
  tasks: require("../../assets/icons/tasks.png"),
  dashboard: require("../../assets/icons/dashboard.png"),
};
export type IconName = keyof typeof assets;
export function AppIcon({
  name,
  size = 28,
  tintColor = "#f3d6b0",
}: {
  name: IconName;
  size?: number;
  tintColor?: string;
}) {
  return (
    <Image
      source={assets[name]}
      accessible={false}
      style={{ width: size, height: size, tintColor }}
    />
  );
}
