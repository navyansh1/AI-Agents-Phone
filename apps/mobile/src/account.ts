import { useEffect, useState } from "react";
import { Agent } from "./agent";

export type Account = { signedIn: boolean; anonymous: boolean; email: string };
const empty: Account = { signedIn: false, anonymous: false, email: "" };
let current = empty;
const listeners = new Set<(a: Account) => void>();

/** Reads who is signed in on the phone (guest or email) and tells every screen using {@link useAccount}. */
export async function refreshAccount() {
  if (typeof Agent.account !== "function") return current;
  current = { ...empty, ...JSON.parse(await Agent.account()) };
  listeners.forEach((l) => l(current));
  return current;
}

/** Guests (Firebase Anonymous Auth) can't use the web dashboard or AI-app links until they make an account. */
export function useAccount() {
  const [account, setAccount] = useState(current);
  useEffect(() => {
    listeners.add(setAccount);
    void refreshAccount().catch(() => {});
    return () => {
      listeners.delete(setAccount);
    };
  }, []);
  return account;
}
