// Client configuration is public at runtime, but key values stay out of Git history.
fetch("/firebase-config.json", { cache: "no-store" })
  .then((response) => {
    if (!response.ok) throw new Error("Workspace configuration unavailable");
    return response.json();
  })
  .then((config) => {
    (globalThis as any).__LINEKEEPER_FIREBASE__ = config;
  })
  .catch(() => {
    /* The labelled preview remains available without a workspace. */
  })
  .finally(() => {
    void import("./main");
  });
