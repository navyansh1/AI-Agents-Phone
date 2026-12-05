import { router, useRootNavigationState } from "expo-router";
import { useEffect, useRef } from "react";
import { Agent } from "../agent";

export function FirstLaunch() {
  const navigation = useRootNavigationState();
  const checked = useRef(false);
  useEffect(() => {
    if (!navigation?.key || checked.current) return;
    checked.current = true;
    void Agent.settings()
      .then((value: string) => {
        if (!JSON.parse(value).email) router.replace("/setup");
      })
      .catch(() => {});
  }, [navigation?.key]);
  return null;
}
