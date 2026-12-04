import { after, before, test } from "node:test";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc } from "firebase/firestore";
let env: RulesTestEnvironment;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-linekeeper",
    firestore: { rules: readFileSync("firebase/firestore.rules", "utf8") },
  });
});
after(async () => {
  await env?.cleanup();
});
test("workspaces cannot cross-read or cross-write", async () => {
  const a = env.authenticatedContext("alice").firestore(),
    b = env.authenticatedContext("bob").firestore();
  await assertSucceeds(
    setDoc(doc(a, "users/alice/calls/test"), { status: "completed" }),
  );
  await assertFails(getDoc(doc(b, "users/alice/calls/test")));
  await assertFails(
    setDoc(doc(b, "users/alice/devices/phone"), { status: "running" }),
  );
});
test("unsigned clients cannot see transcripts", async () => {
  await assertFails(
    getDoc(
      doc(
        env.unauthenticatedContext().firestore(),
        "users/alice/calls/test/turns/00000",
      ),
    ),
  );
});
test("commands need an allowed type, destination, mission and bounded expiry", async () => {
  const db = env.authenticatedContext("alice").firestore(),
    now = Date.now();
  const command = {
    deviceId: "phone",
    type: "call",
    to: "+919876543210",
    mission: "Ask hours",
    createdAt: now,
    expiresAt: now + 60000,
    status: "pending",
  };
  await assertSucceeds(setDoc(doc(db, "users/alice/commands/good"), command));
  for (const [key, value] of Object.entries({
    type: "shell",
    to: "*123#",
    mission: "",
    expiresAt: now + 86400000,
  })) {
    await assertFails(
      setDoc(doc(db, "users/alice/commands/bad-" + key), {
        ...command,
        [key]: value,
      }),
    );
  }
});
