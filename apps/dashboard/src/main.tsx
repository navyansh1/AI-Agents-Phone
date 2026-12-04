import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  LayoutDashboard,
  ListTodo,
  Users,
  Settings,
  Radio,
  Search,
  ArrowUpRight,
  ArrowDownLeft,
  Download,
  Plus,
  X,
  Power,
  Wifi,
  BatteryCharging,
  Check,
  AlertTriangle,
  LogOut,
  Globe,
  BookOpen,
  Clock,
  Shield,
} from "lucide-react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  type User,
} from "firebase/auth";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  addDoc,
  setDoc,
  doc,
  deleteDoc,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { demoCalls, demoDevices } from "./demo";
import {
  metrics,
  isOnline,
  makeCommand,
  parseCsv,
  csvExport,
  type CallRecord,
  type Device,
} from "../../../packages/core";
import "./style.css";
type Turn = { role: string; text: string; at: number; sequence: number };
type Task = {
  id: string;
  type: string;
  to?: string;
  mission?: string;
  status: string;
  error?: string;
  createdAt: number;
};
const time = (n: number) =>
  new Date(n).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
const date = (n: number) =>
  new Date(n).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const duration = (s = 0) => `${Math.floor(s / 60)}m ${s % 60}s`;
function App() {
  const [user, setUser] = useState<User | null>(null),
    [demo, setDemo] = useState(false),
    [tab, setTab] = useState("Overview"),
    [calls, setCalls] = useState<CallRecord[]>([]),
    [devices, setDevices] = useState<Device[]>([]),
    [tasks, setTasks] = useState<Task[]>([]),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [selected, setSelected] = useState<CallRecord | null>(null),
    [turns, setTurns] = useState<Turn[]>([]),
    [modal, setModal] = useState(false),
    [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(true);
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(""),
    [mission, setMission] = useState(""),
    [deviceId, setDeviceId] = useState(""),
    [contacts, setContacts] = useState<Record<string, string>[]>([]),
    [campaignName, setCampaignName] = useState("Follow-up calls"),
    [consent, setConsent] = useState(false);
  const [language, setLanguage] = useState("English and Tamil"),
    [knowledge, setKnowledge] = useState(""),
    [businessName, setBusinessName] = useState(""),
    [autoAnswer, setAutoAnswer] = useState(false),
    [dailyLimit, setDailyLimit] = useState(10),
    [startHour, setStartHour] = useState(9),
    [endHour, setEndHour] = useState(20);
  const notify = (text: string) => {
    setNotice(text);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const [, setClock] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setClock((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (selected) {
      const current = calls.find((c) => c.id === selected.id);
      if (current) setSelected(current);
    }
  }, [calls]);
  useEffect(
    () =>
      auth
        ? onAuthStateChanged(auth, (u) => {
            setUser(u);
            setLoading(false);
          })
        : (setLoading(false), undefined),
    [],
  );
  useEffect(() => {
    if (demo) {
      setCalls(demoCalls);
      setDevices(demoDevices);
      setTasks([]);
      return;
    }
    setCalls([]);
    setDevices([]);
    setTasks([]);
    if (!user || !db) return;
    const base = `users/${user.uid}`;
    const error = (e: Error) => notify(e.message);
    const unsubs = [
      onSnapshot(
        query(
          collection(db, `${base}/calls`),
          orderBy("createdAt", "desc"),
          limit(500),
        ),
        (s) =>
          setCalls(
            s.docs.map((d) => ({ ...d.data(), id: d.id }) as CallRecord),
          ),
        error,
      ),
      onSnapshot(
        collection(db, `${base}/devices`),
        (s) =>
          setDevices(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Device)),
        error,
      ),
      onSnapshot(
        query(
          collection(db, `${base}/commands`),
          orderBy("createdAt", "desc"),
          limit(100),
        ),
        (s) => setTasks(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Task)),
        error,
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user, demo]);
  useEffect(() => {
    if (!deviceId && devices.length) setDeviceId(devices[0].id);
  }, [devices]);
  useEffect(() => {
    setTurns([]);
    if (!selected) return;
    if (demo) {
      if (selected.status === "completed")
        setTurns([
          {
            role: "agent",
            text: "Hello, I’m an AI assistant calling on behalf of the owner. Is it okay to continue?",
            at: selected.createdAt,
            sequence: 0,
          },
          {
            role: "caller",
            text: "Yes. Please ask them to call back tomorrow morning.",
            at: selected.createdAt + 5000,
            sequence: 1,
          },
        ]);
      return;
    }
    if (!user || !db) return;
    return onSnapshot(
      query(
        collection(db, `users/${user.uid}/calls/${selected.id}/turns`),
        orderBy("sequence"),
      ),
      (s) => setTurns(s.docs.map((d) => d.data() as Turn)),
      (e) => notify(e.message),
    );
  }, [selected?.id, demo, user]);
  const queue = async (
    type: "call" | "stop" | "hangup",
    to?: string,
    task?: string,
  ) => {
    if (demo) {
      notify(
        "Preview only. Sign in and connect a phone to send real commands.",
      );
      return;
    }
    if (!user || !db) throw Error("Sign in first");
    const command = makeCommand(deviceId, type, to, task);
    if (type === "call") {
      const d = devices.find((d) => d.id === deviceId);
      if (!d || !isOnline(d))
        throw Error("Device is offline. Start the agent on the phone.");
      if (!d.qualified)
        throw Error("Qualify both SIM audio directions on the phone first.");
    }
    await addDoc(collection(db, `users/${user.uid}/commands`), command);
    notify(
      type === "call"
        ? "Call task queued. The phone will validate it before dialing."
        : "Stop command queued. Delivery requires an online phone.",
    );
  };
  const exportData = () => {
    const blob = new Blob(
      [
        csvExport(
          calls.map((c) => ({
            number: c.to,
            direction: c.direction,
            status: c.status,
            time: new Date(c.createdAt).toISOString(),
            durationSeconds: c.durationSeconds || 0,
            summary: c.summary || "",
            error: c.error || "",
          })),
        ),
      ],
      { type: "text/csv" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "linekeeper-calls.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const stats = metrics(calls),
    active = devices.filter((d) => isOnline(d)).length;
  const shown = calls.filter(
    (c) =>
      (filter === "all" || c.direction === filter || c.status === filter) &&
      `${c.to} ${c.summary || ""} ${c.mission || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const callTable = (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>CONTACT / NUMBER</th>
            <th>DIRECTION</th>
            <th>OUTCOME</th>
            <th>DURATION</th>
            <th>TIME</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((c) => (
            <tr
              key={c.id}
              onClick={() => setSelected(c)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") setSelected(c);
              }}
            >
              <td>
                <span className="number">{c.to}</span>
                <small>
                  {c.mission?.slice(0, 55) || "Receptionist enquiry"}
                </small>
              </td>
              <td>
                <span className="direction">
                  {c.direction === "inbound" ? (
                    <ArrowDownLeft size={15} />
                  ) : (
                    <ArrowUpRight size={15} />
                  )}{" "}
                  {c.direction === "inbound" ? "Incoming" : "Outgoing"}
                </span>
              </td>
              <td>
                <span className={`badge ${c.status}`}>
                  {c.status.replaceAll("_", " ")}
                </span>
              </td>
              <td className="mono">{duration(c.durationSeconds)}</td>
              <td>
                {time(c.createdAt)}
                <small>{date(c.createdAt)}</small>
              </td>
              <td>
                <button className="icon-btn" aria-label={`View call ${c.to}`}>
                  <ArrowUpRight size={18} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!shown.length && (
        <div className="empty">
          <Phone size={30} />
          <h3>Your first conversation starts here.</h3>
          <p>
            Connect your phone, qualify SIM audio, then create a call task.
            Incoming calls will appear automatically.
          </p>
          <button className="primary" onClick={() => setTab("Devices")}>
            Set up a device
          </button>
        </div>
      )}
    </div>
  );
  if (loading) return <div className="loading">Opening Linekeeper…</div>;
  if (!user && !demo)
    return (
      <div className="login">
        <div className="login-story">
          <div className="brand">
            <span className="brand-icon">
              <img src="/linekeeper-logo.png" alt="" width="32" height="32" />
            </span>{" "}
            linekeeper<span className="brand-period">.</span>
          </div>
          <div>
            <p className="eyebrow">YOUR PHONE. A LITTLE MORE CAPABLE.</p>
            <h1>
              Every call,
              <br />
              taken care of.
            </h1>
            <p>
              A desk for your phone agent. Give it a task, keep an eye on
              conversations, and pick up where it leaves off.
            </p>
          </div>
          <div className="login-foot">
            <span>
              <Shield size={16} /> Your data, your workspace
            </span>
            <span>SIM calling · Gemini Live · Firebase</span>
          </div>
        </div>
        <div className="login-form">
          <div>
            <p className="eyebrow">PHONE AGENT WORKSPACE</p>
            <h2>{register ? "Create your workspace" : "Welcome back."}</h2>
            <p className="muted">
              {register
                ? "Use these credentials on your Android phone too."
                : "Sign in to see your calls and connected phones."}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  if (!auth) throw Error("Firebase is not configured");
                  if (register)
                    await createUserWithEmailAndPassword(auth, email, password);
                  else await signInWithEmailAndPassword(auth, email, password);
                });
              }}
            >
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={register ? "new-password" : "current-password"}
                />
              </label>
              <button className="primary full" disabled={busy}>
                {busy
                  ? "Connecting…"
                  : register
                    ? "Create workspace"
                    : "Sign in"}
              </button>
            </form>
            {notice && (
              <p role="alert" className="notice">
                {notice}
              </p>
            )}
            <button className="text-btn" onClick={() => setRegister(!register)}>
              {register
                ? "Already have an account? Sign in"
                : "New here? Create a workspace"}
            </button>
            {!register && (
              <button
                className="text-btn"
                onClick={() =>
                  run(async () => {
                    if (!auth || !email) throw Error("Enter your email first");
                    await sendPasswordResetEmail(auth, email);
                    notify("Password reset email requested.");
                  })
                }
              >
                Reset password
              </button>
            )}
            <div className="preview-link">
              <span>Want to look around first?</span>
              <button
                onClick={() => {
                  setDemo(true);
                  setNotice("");
                }}
              >
                Explore the preview
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">
            <img src="/linekeeper-logo.png" alt="" width="32" height="32" />
          </span>{" "}
          linekeeper<span className="brand-period">.</span>
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {[
            [LayoutDashboard, "Overview"],
            [Phone, "Call history"],
            [ListTodo, "Call tasks"],
            [Users, "Campaigns"],
            [Radio, "Devices"],
            [Settings, "Agent settings"],
          ].map(([Icon, label]: any) => (
            <button
              className={tab === label ? "active" : ""}
              key={label}
              onClick={() => setTab(label)}
            >
              <Icon size={19} />
              {label}
              {label === "Call tasks" &&
                tasks.filter((t) => t.status === "pending").length > 0 && (
                  <b>{tasks.filter((t) => t.status === "pending").length}</b>
                )}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <div className="small-wave">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <strong>
            A good conversation
            <br />
            starts with listening.
          </strong>
          <p>One phone. One call at a time.</p>
        </div>
        <div className="profile">
          <span className="avatar">
            {demo ? "P" : user?.email?.[0].toUpperCase()}
          </span>
          <div>
            <strong>
              {demo ? "Preview workspace" : user?.email?.split("@")[0]}
            </strong>
            <small>{demo ? "Sample data only" : "Personal workspace"}</small>
          </div>
          <button
            className="icon-btn"
            aria-label="Sign out"
            onClick={() => {
              if (demo) setDemo(false);
              else auth && signOut(auth);
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <span>
            Workspace <span className="slash">/</span> <strong>{tab}</strong>
          </span>
          <div>
            <span className="connection">
              <i className={active ? "online" : ""} />
              {demo
                ? "Preview mode"
                : `${active} device${active === 1 ? "" : "s"} online`}
            </span>
            <button
              className="icon-btn"
              title="Agent settings"
              onClick={() => setTab("Agent settings")}
            >
              <Settings size={18} />
            </button>
          </div>
        </header>
        <div className="content">
          {demo && (
            <div className="preview-banner">
              <span>
                Preview workspace · these are sample conversations. No phone is
                connected.
              </span>
              <button onClick={() => setDemo(false)}>
                Connect your workspace
              </button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                {tab === "Overview"
                  ? "YOUR CONVERSATIONS, AT A GLANCE"
                  : "PHONE AGENT WORKSPACE"}
              </p>
              <h1>
                {tab === "Overview" ? "Keep the conversation going." : tab}
              </h1>
              <p className="muted">
                {tab === "Overview"
                  ? "A clear view of what your phone has been up to."
                  : tab === "Devices"
                    ? "Your phone does the work. This is where you keep an eye on it."
                    : tab === "Campaigns"
                      ? "Organize consented follow-ups and personal call tasks."
                      : "Your phone, working with your instructions."}
              </p>
            </div>
            {["Overview", "Call history"].includes(tab) && (
              <div className="actions">
                <button className="secondary" onClick={exportData}>
                  <Download size={16} /> Export
                </button>
                <button className="primary" onClick={() => setModal(true)}>
                  <Plus size={17} /> New call task
                </button>
              </div>
            )}
          </div>
          {notice && (
            <div className="notice" role="status">
              {notice}
              <button
                className="icon-btn"
                onClick={() => setNotice("")}
                aria-label="Dismiss"
              >
                <X size={16} />
              </button>
            </div>
          )}
          {tab === "Overview" && (
            <>
              <div className="metrics">
                {[
                  [
                    PhoneOutgoing,
                    "Calls made",
                    stats.outbound,
                    "Outgoing attempts",
                  ],
                  [
                    PhoneIncoming,
                    "Calls received",
                    stats.inbound,
                    "Incoming calls",
                  ],
                  [
                    Check,
                    "Connected & completed",
                    stats.completed,
                    "Finished conversations",
                  ],
                  [
                    Phone,
                    "Didn’t connect",
                    stats.failed,
                    "Missed, busy, or failed",
                  ],
                ].map(([Icon, label, value, caption]: any) => (
                  <div className="metric" key={label}>
                    <div>
                      <span>{label}</span>
                      <Icon size={19} />
                    </div>
                    <strong>{value.toString().padStart(2, "0")}</strong>
                    <small>{caption}</small>
                  </div>
                ))}
              </div>
              <section className="agent-strip">
                <div className="orb">
                  <div className="wave">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
                <div>
                  <span className="eyebrow">THE PHONE AGENT</span>
                  <h3>
                    {active
                      ? "Ready when the phone is."
                      : "Let’s bring your agent online."}
                  </h3>
                  <p>
                    {active
                      ? "Your device handles calls and connects directly to Gemini."
                      : "Install Linekeeper on Android to start receiving call events."}
                  </p>
                </div>
                <button className="secondary" onClick={() => setTab("Devices")}>
                  Manage devices
                </button>
              </section>
            </>
          )}
          {["Overview", "Call history"].includes(tab) && (
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>
                    Recent conversations{" "}
                    <span className="count">{calls.length}</span>
                  </h2>
                  <p>
                    Every attempt has a story. Open a call to see the details.
                  </p>
                </div>
                <div className="search">
                  <Search size={17} />
                  <input
                    aria-label="Search calls"
                    placeholder="Search calls…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="tabs">
                {[
                  ["all", "All calls"],
                  ["inbound", "Incoming"],
                  ["outbound", "Outgoing"],
                  ["completed", "Completed"],
                  ["failed", "Failed"],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    className={filter === v ? "selected" : ""}
                    onClick={() => setFilter(v)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {callTable}
              <div className="panel-foot">
                Showing {shown.length} of the most recent {calls.length} calls
                <span>{stats.minutes} conversation minutes</span>
              </div>
            </section>
          )}
          {tab === "Call tasks" && (
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>Give your agent a task</h2>
                  <p>
                    Ask a business about hours, availability, or an appointment.
                  </p>
                </div>
                <button className="primary" onClick={() => setModal(true)}>
                  <Plus size={16} /> New task
                </button>
              </div>
              {tasks.length ? (
                <div className="task-list">
                  {tasks.map((t) => (
                    <article key={t.id}>
                      <div className="task-icon">
                        <ListTodo size={20} />
                      </div>
                      <div>
                        <h3>{t.mission || t.type}</h3>
                        <p>
                          {t.to || "Device control"} · {time(t.createdAt)}
                        </p>
                        {t.error && <small className="error">{t.error}</small>}
                      </div>
                      <span className={`badge ${t.status}`}>{t.status}</span>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty">
                  <ListTodo size={30} />
                  <h3>A small errand, handled.</h3>
                  <p>
                    Your queued tasks and their delivery status appear here. A
                    task is accepted only after the phone validates it.
                  </p>
                </div>
              )}
            </section>
          )}
          {tab === "Devices" && (
            <>
              <div className="device-grid">
                {devices.map((d) => (
                  <section className="panel device" key={d.id}>
                    <div className="device-top">
                      <div className="phone-drawing">
                        <i />
                      </div>
                      <span
                        className={`badge ${isOnline(d) ? "completed" : "failed"}`}
                      >
                        {isOnline(d) ? "Online" : "Offline"}
                      </span>
                    </div>
                    <h2>{d.name}</h2>
                    <p className="muted mono">{d.id}</p>
                    <div className="device-facts">
                      <span>
                        <BatteryCharging size={18} />
                        {d.battery}% · {d.charging ? "Charging" : "On battery"}
                      </span>
                      <span>
                        <Wifi size={18} />
                        {d.internet
                          ? "Internet connected"
                          : "Internet unavailable"}
                      </span>
                      <span>
                        <Shield size={18} />
                        {d.qualified
                          ? "Two-way audio qualified"
                          : "Audio test required"}
                      </span>
                      <span>
                        <Clock size={18} />
                        Last seen {time(d.lastSeen)}
                      </span>
                    </div>
                    {d.error && <p className="error">{d.error}</p>}
                    <button
                      className="danger"
                      onClick={() => {
                        setDeviceId(d.id);
                        if (
                          confirm(
                            "Stop the phone agent? An active AI call will end.",
                          )
                        )
                          run(async () => {
                            if (!user || !db) return;
                            await addDoc(
                              collection(db, `users/${user.uid}/commands`),
                              makeCommand(d.id, "stop"),
                            );
                            notify("Stop requested.");
                          });
                      }}
                    >
                      <Power size={16} /> Stop this agent
                    </button>
                  </section>
                ))}
              </div>
              <section className="panel setup">
                <h2>Connect your Android phone</h2>
                <ol>
                  <li>
                    Install the APK from this repository, then open Linekeeper.
                  </li>
                  <li>
                    Sign in with this workspace’s email and password. Add your
                    Gemini API key on the phone.
                  </li>
                  <li>
                    Grant permissions, set it as the default phone app, and
                    choose Unrestricted battery usage.
                  </li>
                  <li>
                    Run <code>npm run bridge</code> on your computer while USB
                    debugging is authorized.
                  </li>
                  <li>
                    Start the agent. Complete a consented two-way SIM audio test
                    before enabling auto-answer.
                  </li>
                </ol>
                <p className="muted">
                  No static IP is needed. The phone opens outbound Firebase and
                  Gemini connections. After reboot, the audio helper must be
                  restarted.
                </p>
              </section>
            </>
          )}
          {tab === "Campaigns" && (
            <section className="panel settings">
              <h2>A thoughtful follow-up queue.</h2>
              <p className="muted">
                Import contacts with a <code>phone</code> column in E.164
                format. Optional: name, mission, consent. The phone checks its
                own allowlist, hours, and daily limit before dialing.
              </p>
              <div className="callout">
                <AlertTriangle size={20} />
                <p>
                  Ordinary personal SIMs are for testing, receptionist use, and
                  permitted personal tasks. Production promotional calling
                  requires the carrier’s designated commercial resources and
                  applicable consent. Importing a list does not authorize
                  calling it.
                </p>
              </div>
              <label>
                Queue name
                <input
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                />
              </label>
              <label>
                Device
                <select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                >
                  <option value="">Choose device</option>
                  {devices.map((d) => (
                    <option value={d.id} key={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Default task
                <textarea
                  value={mission}
                  onChange={(e) => setMission(e.target.value)}
                  placeholder="Ask whether…"
                />
              </label>
              <label className="upload">
                Import CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) =>
                    run(async () => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setContacts(parseCsv(await file.text()));
                      notify(
                        "Contacts imported for review. No calls have been placed.",
                      );
                    })
                  }
                />
              </label>
              {contacts.length > 0 && (
                <>
                  <p>
                    {contacts.length} contacts imported. Up to 10 may be queued
                    per batch.
                  </p>
                  <div className="contact-preview">
                    {contacts.slice(0, 10).map((c, i) => (
                      <div key={i}>
                        <span>{c.name || c.phone}</span>
                        <code>{c.phone}</code>
                      </div>
                    ))}
                  </div>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    These are consented tests or permitted personal tasks; every
                    destination is in my phone’s allowlist.
                  </label>
                  <button
                    className="primary"
                    disabled={!consent || busy || demo}
                    onClick={() =>
                      run(async () => {
                        if (!user || !db) return;
                        const eligible = contacts.slice(0, 10);
                        for (const c of eligible) {
                          const cmd = makeCommand(
                            deviceId,
                            "call",
                            c.phone,
                            c.mission || mission,
                          );
                          await addDoc(
                            collection(db, `users/${user.uid}/commands`),
                            { ...cmd, campaign: campaignName },
                          );
                        }
                        setContacts(contacts.slice(eligible.length));
                        notify(
                          `${eligible.length} call tasks queued. Commands expire after 15 minutes and are never automatically retried.`,
                        );
                      })
                    }
                  >
                    Queue reviewed contacts
                  </button>
                </>
              )}
            </section>
          )}
          {tab === "Agent settings" && (
            <section className="panel settings">
              <div className="section-heading">
                <div>
                  <h2>A voice that knows your business.</h2>
                  <p>
                    Settings are sent to the selected phone. Keys and outgoing
                    allowlists stay on the device.
                  </p>
                </div>
              </div>
              <label>
                Device
                <select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                >
                  <option value="">Choose device</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Business / owner name
                <input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Your business"
                />
              </label>
              <label>
                Preferred languages
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  {[
                    "English and Tamil",
                    "Tamil",
                    "English",
                    "Hindi",
                    "English and Hindi",
                  ].map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
              <label>
                Business reference
                <textarea
                  rows={7}
                  value={knowledge}
                  onChange={(e) => setKnowledge(e.target.value)}
                  placeholder="Opening hours, services, prices, FAQs, and how callers can reach a human…"
                />
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={autoAnswer}
                  onChange={(e) => setAutoAnswer(e.target.checked)}
                />
                Auto-answer after hardware qualification
              </label>
              <div className="form-grid">
                <label>
                  Daily outgoing limit
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Number(e.target.value))}
                  />
                </label>
                <label>
                  Start hour
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={startHour}
                    onChange={(e) => setStartHour(Number(e.target.value))}
                  />
                </label>
                <label>
                  End hour
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={endHour}
                    onChange={(e) => setEndHour(Number(e.target.value))}
                  />
                </label>
              </div>
              <button
                className="primary"
                disabled={busy || demo}
                onClick={() =>
                  run(async () => {
                    if (!user || !db) return;
                    if (startHour >= endHour)
                      throw Error("End hour must be after start hour");
                    const command = {
                      ...makeCommand(deviceId, "settings"),
                      settings: {
                        businessName,
                        language,
                        knowledge,
                        autoAnswer,
                        dailyLimit,
                        startHour,
                        endHour,
                      },
                    };
                    await addDoc(
                      collection(db, `users/${user.uid}/commands`),
                      command,
                    );
                    notify(
                      "Settings update queued. Check task status for delivery.",
                    );
                  })
                }
              >
                Send settings to phone
              </button>
              <div className="callout">
                <BookOpen size={20} />
                <p>
                  Language quality and call-audio support must be tested on your
                  actual device. Gemini inference runs in Google’s cloud;
                  orchestration and audio routing run on your phone.
                </p>
              </div>
            </section>
          )}
          <footer>
            <span>
              <Shield size={14} /> Phone orchestration · Firebase sync
            </span>
            <span>Linekeeper · One conversation at a time.</span>
          </footer>
        </div>
      </main>
      {modal && (
        <div className="overlay" onClick={() => setModal(false)}>
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label="New call task"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close icon-btn"
              aria-label="Close"
              onClick={() => setModal(false)}
            >
              <X />
            </button>
            <p className="eyebrow">A LITTLE HELP ON THE LINE</p>
            <h2>What should your agent ask?</h2>
            <p className="muted">
              The phone validates the number and calling hours before dialing.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await queue("call", target, mission);
                  if (!demo) setModal(false);
                });
              }}
            >
              <label>
                Phone
                <select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  required
                >
                  <option value="">Select a connected device</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Number to call
                <input
                  placeholder="+919876543210"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  required
                />
              </label>
              <label>
                Task
                <textarea
                  placeholder="Call the clinic and ask which appointment slots are available tomorrow. Don’t book anything yet."
                  value={mission}
                  onChange={(e) => setMission(e.target.value)}
                  required
                  maxLength={3000}
                />
              </label>
              <button disabled={busy} className="primary full">
                Queue call task
              </button>
            </form>
          </section>
        </div>
      )}
      {selected && (
        <div className="drawer-overlay" onClick={() => setSelected(null)}>
          <aside
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Call details"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="icon-btn close"
              onClick={() => setSelected(null)}
              aria-label="Close details"
            >
              <X />
            </button>
            <p className="eyebrow">CONVERSATION DETAILS</p>
            <h2>{selected.to}</h2>
            <div className="call-meta">
              <span className={`badge ${selected.status}`}>
                {selected.status.replaceAll("_", " ")}
              </span>
              <span>
                {duration(selected.durationSeconds)} ·{" "}
                {date(selected.createdAt)} at {time(selected.createdAt)}
              </span>
            </div>
            <h3>Agent brief</h3>
            <p>{selected.mission || "Receive the call and take a message."}</p>
            <div className="summary">
              <p className="eyebrow">CALL SUMMARY</p>
              <p>
                {selected.summary ||
                  (selected.summaryStatus === "pending"
                    ? "Summary is being generated on the phone…"
                    : selected.summaryStatus === "failed"
                      ? "Summary generation failed. The transcript is retained."
                      : "No conversation summary is available for this attempt.")}
              </p>
            </div>
            {selected.error && <p className="error">{selected.error}</p>}
            <h3>
              Transcript <span className="count">{turns.length}</span>
            </h3>
            {turns.length ? (
              turns.map((t, i) => (
                <div className={`turn ${t.role}`} key={i}>
                  <div>
                    <strong>
                      {t.role === "agent" ? "Linekeeper" : "Caller"}
                    </strong>
                    <small>{time(t.at)}</small>
                  </div>
                  <p>{t.text}</p>
                </div>
              ))
            ) : (
              <p className="muted">
                No captured transcript. A call connection alone does not prove
                working AI audio.
              </p>
            )}
            <button
              className="secondary"
              onClick={() => {
                setTarget(selected.to);
                setMission(
                  selected.mission || "Follow up on the previous call",
                );
                setSelected(null);
                setModal(true);
              }}
            >
              Create follow-up task
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
