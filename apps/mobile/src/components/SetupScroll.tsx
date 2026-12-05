import React, { createContext, useContext, useState } from "react";
import { Animated } from "react-native";

// Scroll position of the current setup page, shared with the floating header.
const Context = createContext<Animated.Value | null>(null);
export const SETUP_HEADER_HEIGHT = 86;

export function SetupScrollProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [scrollY] = useState(() => new Animated.Value(0));
  return <Context.Provider value={scrollY}>{children}</Context.Provider>;
}
export function useSetupScroll() {
  const value = useContext(Context);
  if (!value) throw new Error("Setup scroll unavailable");
  return value;
}
