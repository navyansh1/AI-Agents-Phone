import { useEffect, useState } from "react";
import * as Contacts from "expo-contacts/legacy";

// Saved contact names keyed by the last 10 digits, read once per launch and only when the
// Contacts permission (asked during phone setup) is already granted. Nothing leaves the phone.
let names: Map<string, string> | null = null;
let pending: Promise<Map<string, string>> | null = null;
const key = (n = "") => n.replace(/\D/g, "").slice(-10);

function load() {
  pending ??= (async () => {
    const map = new Map<string, string>();
    try {
      if ((await Contacts.getPermissionsAsync()).status !== "granted") return map;
      const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
      for (const c of data)
        for (const p of c.phoneNumbers ?? []) {
          const k = key(p.number || p.digits);
          if (k.length === 10 && c.name && !map.has(k)) map.set(k, c.name);
        }
    } catch {
      // No contacts: lists fall back to numbers.
    }
    names = map;
    return map;
  })();
  return pending;
}

/** Lookup for saved names: `nameOf("+919566216689")` → "Mommy", or undefined. */
export function useContactNames() {
  const [map, setMap] = useState(names);
  useEffect(() => {
    if (!map) void load().then(setMap);
  }, [map]);
  return (n?: string) => (n ? map?.get(key(n)) : undefined);
}
