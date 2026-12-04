import type { CallRecord, Device } from "../../../packages/core";
const now = Date.now();
export const demoDevices: Device[] = [
  {
    id: "samsung-desk",
    name: "Samsung Galaxy S25 FE",
    lastSeen: now,
    charging: true,
    battery: 84,
    internet: true,
    qualified: false,
    status: "running",
  },
];
export const demoCalls: CallRecord[] = [
  {
    id: "demo-1",
    deviceId: "samsung-desk",
    to: "+91 90000 00001",
    direction: "inbound",
    status: "completed",
    createdAt: now - 600000,
    durationSeconds: 124,
    summary:
      "The caller asked about opening hours and requested a callback tomorrow morning. No appointment was booked.",
    mission: "Answer an incoming enquiry",
    summaryStatus: "ready",
  },
  {
    id: "demo-2",
    deviceId: "samsung-desk",
    to: "+91 90000 00002",
    direction: "outbound",
    status: "not_connected",
    createdAt: now - 1800000,
    durationSeconds: 0,
    mission: "Ask the business about appointment availability",
  },
  {
    id: "demo-3",
    deviceId: "samsung-desk",
    to: "+91 90000 00003",
    direction: "inbound",
    status: "missed",
    createdAt: now - 3600000,
    durationSeconds: 0,
  },
  {
    id: "demo-4",
    deviceId: "samsung-desk",
    to: "+91 90000 00004",
    direction: "outbound",
    status: "completed",
    createdAt: now - 7200000,
    durationSeconds: 88,
    summary:
      "The business confirmed that enquiries open at 10 am. The agent collected the information and ended the call.",
    summaryStatus: "ready",
    mission: "Confirm enquiry hours",
  },
];
