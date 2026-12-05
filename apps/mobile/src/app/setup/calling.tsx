import { Redirect } from "expo-router";
// Calling options moved to Settings → Advanced; old links land on Phone access.
export default function Calling() {
  return <Redirect href="/setup/access" />;
}
