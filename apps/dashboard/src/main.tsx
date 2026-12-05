import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Phone,
  ListTodo,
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
  LogOut,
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
import { MotionOverlay } from "./MotionOverlay";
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
    [tab, setTab] = useState("Calls"),
    [calls, setCalls] = useState<CallRecord[]>([]),
    [devices, setDevices] = useState<Device[]>([]),
    [tasks, setTasks] = useState<Task[]>([]),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [selected, setSelected] = useState<CallRecord | null>(null),
    [turns, setTurns] = useState<Turn[]>([]),
    [modal, setModal] = useState(false),
    [notice, setNotice] = useState(""),
    [loading, setLoading] = useState(true),
    [connectOpen, setConnectOpen] = useState(false),
    [importOpen, setImportOpen] = useState(false);
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(""),
    [mission, setMission] = useState(""),
    [deviceId, setDeviceId] = useState(""),
    [contacts, setContacts] = useState<Record<string, string>[]>([]),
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
    if (!devices.some((device) => device.id === deviceId))
      setDeviceId(devices[0]?.id || "");
  }, [devices, deviceId]);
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
      notify("Sample data. Connect your workspace to make calls.");
      return;
    }
    if (!user || !db) {
      setConnectOpen(true);
      throw Error("Connect a workspace to send call tasks.");
    }
    const command = makeCommand(deviceId, type, to, task);
    if (type === "call") {
      const d = devices.find((d) => d.id === deviceId);
      if (!d || !isOnline(d))
        throw Error("Device is offline. Start the agent on the phone.");
      if (!d.qualified)
        throw Error("Qualify both SIM audio directions on the phone first.");
    }
    await addDoc(collection(db, `users/${user.uid}/commands`), command);
    notify(type === "call" ? "Call queued." : "Stop requested.");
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
      (filter === "all" ||
        c.direction === filter ||
        c.status === filter ||
        (filter === "unconnected" &&
          [
            "failed",
            "not_connected",
            "busy",
            "missed",
            "rejected",
            "interrupted",
          ].includes(c.status))) &&
      `${c.to} ${c.summary || ""} ${c.mission || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const callTable = (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Number</th>
            <th>Direction</th>
            <th>Outcome</th>
            <th>Duration</th>
            <th>Time</th>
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
          <h3>{calls.length ? "No matching calls" : "No calls yet"}</h3>
          <p>
            {calls.length
              ? "Try another search or clear the filters."
              : "Connect a phone to see your calls here."}
          </p>
          <button
            className="secondary"
            onClick={() =>
              calls.length
                ? (setSearch(""), setFilter("all"))
                : setTab("Devices")
            }
          >
            {calls.length ? "Clear filters" : "Connect phone"}
          </button>
        </div>
      )}
    </div>
  );
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">
            <img src="/linekeeper-logo.png" alt="" width="32" height="32" />
          </span>{" "}
          <span className="wordmark">Linekeeper</span>
        </div>
        <nav>
          {[
            [Phone, "Calls"],
            [ListTodo, "Tasks"],
            [Radio, "Devices"],
            [Settings, "Settings"],
          ].map(([Icon, label]: any) => (
            <button
              className={tab === label ? "active" : ""}
              key={label}
              onClick={() => setTab(label)}
            >
              <Icon size={19} />
              {label}
              {label === "Tasks" &&
                tasks.filter((t) => t.status === "pending").length > 0 && (
                  <b>{tasks.filter((t) => t.status === "pending").length}</b>
                )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {user && !demo ? (
            <>
              <span className="account-email">{user.email}</span>
              <button
                className="icon-btn"
                aria-label="Disconnect workspace"
                onClick={() => auth && signOut(auth)}
              >
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <a
              href="https://github.com/navyansh1/AI-Agents-Phone#quick-start"
              target="_blank"
              rel="noreferrer"
            >
              Setup guide
            </a>
          )}
        </div>
      </aside>
      <main>
        <header className="topbar">
          <span className="connection">
            <i className={!demo && active ? "online" : ""} />
            {loading
              ? "Connecting…"
              : demo
                ? "Sample data"
                : user
                  ? `${active} phone${active === 1 ? "" : "s"} online`
                  : "Workspace not connected"}
          </span>
          <div className="header-actions">
            <button
              className="quiet"
              onClick={() => {
                setDemo(!demo);
                setNotice("");
                setSelected(null);
              }}
            >
              {demo ? "Exit sample data" : "View sample data"}
            </button>
            {(!user || demo) && (
              <button
                className="secondary"
                onClick={() => setConnectOpen(true)}
              >
                Connect workspace
              </button>
            )}
          </div>
        </header>
        <div className="content">
          <div className="page-heading">
            <h1>{tab}</h1>
            {tab === "Calls" && (
              <div className="actions">
                <button
                  className="secondary"
                  disabled={!calls.length}
                  onClick={exportData}
                >
                  <Download size={16} />
                  Export
                </button>
                <button
                  className="primary"
                  onClick={() =>
                    !user && !demo ? setConnectOpen(true) : setModal(true)
                  }
                >
                  <Plus size={17} />
                  New call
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
          {tab === "Calls" && (
            <div className="metrics" aria-label="Call totals">
              {[
                ["Outgoing", stats.outbound],
                ["Incoming", stats.inbound],
                ["Completed", stats.completed],
                ["Didn’t connect", stats.failed],
              ].map(([label, value]) => (
                <div className="metric" key={label}>
                  <span>{label}</span>
                  <strong>{Number(value).toLocaleString("en-IN")}</strong>
                </div>
              ))}
            </div>
          )}
          {tab === "Calls" && (
            <section className="panel">
              <div className="section-heading call-toolbar">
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
                  ["unconnected", "Didn’t connect"],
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
                {shown.length} of {calls.length} calls
                {calls.length === 500 ? " · latest 500" : ""}
                <span>{stats.minutes} conversation minutes</span>
              </div>
            </section>
          )}
          {tab === "Tasks" && (
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>Queue</h2>
                </div>
                <div className="actions">
                  <button
                    className="secondary"
                    onClick={() => setImportOpen(!importOpen)}
                  >
                    Import CSV
                  </button>
                  <button
                    className="primary"
                    onClick={() =>
                      !user && !demo ? setConnectOpen(true) : setModal(true)
                    }
                  >
                    <Plus size={16} />
                    New task
                  </button>
                </div>
              </div>
              {tasks.length ? (
                <div className="task-list">
                  {tasks.map((t) => (
                    <article key={t.id}>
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
                  <h3>No tasks queued</h3>
                  <p>Create a task or import a CSV list.</p>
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
                      disabled={busy || demo || !user}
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
              <details className="panel setup" open={!devices.length}>
                <summary>Connect an Android phone</summary>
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
              </details>
            </>
          )}
          {tab === "Tasks" && importOpen && (
            <section className="panel settings">
              <div className="section-heading inline-heading">
                <h2>Import calls</h2>
                <button
                  className="icon-btn"
                  aria-label="Close import"
                  onClick={() => setImportOpen(false)}
                >
                  <X size={18} />
                </button>
              </div>
              <p className="muted">
                CSV columns: <code>phone</code>, with optional <code>name</code>{" "}
                and <code>mission</code>. Use full numbers, such as
                +919876543210.
              </p>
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
                      notify("CSV ready to review.");
                    })
                  }
                />
              </label>
              {contacts.length > 0 && (
                <>
                  <p>{contacts.length} numbers. Queue up to 10 at a time.</p>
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
                    I have permission to call these numbers, and they are in the
                    phone’s allowlist.
                  </label>
                  <button
                    className="primary"
                    disabled={!consent || busy || demo || !user}
                    onClick={() =>
                      run(async () => {
                        if (!user || !db) return;
                        const eligible = contacts.slice(0, 10);
                        for (const c of eligible) {
                          await queue("call", c.phone, c.mission || mission);
                          setContacts((rows) => rows.slice(1));
                        }
                        notify(`${eligible.length} calls queued.`);
                      })
                    }
                  >
                    Queue reviewed contacts
                  </button>
                </>
              )}
            </section>
          )}
          {tab === "Settings" && (
            <section className="panel settings">
              <div className="section-heading">
                <div>
                  <h2>Phone settings</h2>
                  <p>
                    Sent to the selected phone. API keys stay on the device.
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
                disabled={busy || demo || !user || !deviceId}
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
                    notify("Settings queued. Check Tasks for delivery.");
                  })
                }
              >
                Save to phone
              </button>
            </section>
          )}
        </div>
      </main>
      <MotionOverlay open={connectOpen} onClose={() => setConnectOpen(false)}>
        <section
          className="dialog connect-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Connect workspace"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            className="close icon-btn"
            aria-label="Close connection panel"
            onClick={() => setConnectOpen(false)}
          >
            <X size={18} />
          </button>
          <h2>{register ? "Create workspace" : "Connect workspace"}</h2>
          <p className="muted">Use the same account as your phone.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              run(async () => {
                if (!auth) throw Error("Workspace configuration unavailable.");
                if (register)
                  await createUserWithEmailAndPassword(auth, email, password);
                else await signInWithEmailAndPassword(auth, email, password);
                setPassword("");
                setDemo(false);
                setConnectOpen(false);
                setNotice("");
              });
            }}
          >
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                minLength={8}
                autoComplete={register ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            <button className="primary full" disabled={busy}>
              {busy ? "Connecting…" : register ? "Create workspace" : "Connect"}
            </button>
          </form>
          {notice && (
            <p className="error" role="alert">
              {notice}
            </p>
          )}
          <button className="text-btn" onClick={() => setRegister(!register)}>
            {register ? "Use an existing workspace" : "Create a workspace"}
          </button>
          {!register && (
            <button
              className="text-btn"
              onClick={() =>
                run(async () => {
                  if (!auth || !email) throw Error("Enter your email first.");
                  await sendPasswordResetEmail(auth, email);
                  notify("Password reset email requested.");
                })
              }
            >
              Reset password
            </button>
          )}
        </section>
      </MotionOverlay>
      <MotionOverlay open={modal} onClose={() => setModal(false)}>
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
          <h2>New call task</h2>
          <p className="muted">
            The phone checks your allowlist and calling hours.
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
      </MotionOverlay>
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
            <h3>Task</h3>
            <p>{selected.mission || "Receive the call and take a message."}</p>
            <div className="summary">
              <p className="eyebrow">Summary</p>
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
              <p className="muted">No transcript available.</p>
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
