import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizePhone,
  makeCommand,
  parseCsv,
  metrics,
  isOnline,
  csvExport,
} from "../packages/core.ts";
test("dial destinations reject service codes, short codes and injected URI syntax", () => {
  for (const input of [
    "112",
    "*123#",
    "tel:+919999999999",
    "+919999999999;123",
    "+00000000",
    "+919999999999\n123",
  ])
    assert.throws(() => normalizePhone(input));
  assert.equal(normalizePhone("+91 (98765) 43210"), "+919876543210");
});
test("call tasks have a bounded expiry and require a mission and a device", () => {
  assert.throws(() => makeCommand("../other", "call", "+919876543210", "Task"));
  assert.throws(() => makeCommand("phone", "call", "+919876543210", ""));
  const c = makeCommand(
    "phone",
    "call",
    "+919876543210",
    "Ask opening hours",
    1000,
  );
  assert.equal(c.expiresAt, 901000);
  assert.equal(c.status, "pending");
  assert.equal(makeCommand("phone", "stop").to, undefined);
});
test("CSV supports quoted names and multiline missions without dialing anything", () => {
  const parsed = parseCsv(
    '\uFEFFname,phone,mission\r\n"Shop, Chennai",+919876543210,"Ask hours\nand availability"\r\n',
  );
  assert.equal(parsed[0].name, "Shop, Chennai");
  assert.equal(parsed[0].mission, "Ask hours\nand availability");
  assert.throws(() => parseCsv('phone,name\n+919876543210,"incomplete'));
  assert.throws(() => parseCsv("name\nShop"));
});
test("metrics do not equate attempts with connected calls", () => {
  const calls: any[] = [
    { direction: "outbound", status: "dialing" },
    { direction: "outbound", status: "not_connected" },
    { direction: "inbound", status: "missed" },
    { direction: "inbound", status: "completed", durationSeconds: 120 },
  ];
  assert.deepEqual(metrics(calls), {
    outbound: 2,
    inbound: 2,
    completed: 1,
    failed: 2,
    minutes: 2,
  });
});
test("stale heartbeat and stopped status are offline", () => {
  assert.equal(
    isOnline({ status: "running", lastSeen: 1000 } as any, 200000),
    false,
  );
  assert.equal(
    isOnline({ status: "stopped", lastSeen: 200000 } as any, 200001),
    false,
  );
});
test("exports escape quotes and preserve multiline summaries", () => {
  assert.equal(
    csvExport([{ summary: 'He said "yes"\nTomorrow' }]),
    '"summary"\r\n"He said ""yes""\nTomorrow"',
  );
});
