import React, { createContext, useContext, useEffect, useState } from "react";
import { Agent } from "./agent";
import { normaliseList } from "./components/PhoneInput";
import firebase from "../../../config/firebase.json";
import androidFirebase from "../../../config/android-firebase.json";
import portal from "../../../config/portal.json";
export const defaults = {
  deviceId: "samsung-desk",
  email: "navyvibrance@gmail.com",
  password: "",
  geminiKey: "",
  businessName: "",
  language: "English, Hindi and Tamil",
  voice: "Zephyr",
  liveModel: "gemini-4-live",
  summaryModel: "gemini-3.8-flash",
  allowlist: "+919884116525",
  humanNumber: "+919884116525",
  answerOnly: "",
  knowledge:
    "A personal phone assistant. No hours, prices or appointment availability have been provided. Take a message when details are unknown.",
  receptionistPrompt:
    "Greet the caller, answer using the reference, take a message and ask when to call back.",
  dailyLimit: "10",
  maxCallSeconds: "300",
  startHour: "9",
  endHour: "20",
  simAccount: "0",
};
type Form = typeof defaults;
type Setup = {
  form: Form;
  set: (key: keyof Form, value: string) => void;
  autoAnswer: boolean;
  setAutoAnswer: (value: boolean) => void;
  ready: boolean;
  savedEmail: string;
  save: () => Promise<void>;
  error: string;
};
const Context = createContext<Setup | null>(null);
export function SetupProvider({ children }: { children: React.ReactNode }) {
  const [form, setForm] = useState(defaults),
    [autoAnswer, setAutoAnswer] = useState(true),
    [ready, setReady] = useState(false),
    [savedEmail, setSavedEmail] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    Agent.settings()
      .then((value: string) => {
        const saved = JSON.parse(value);
        setForm(
          Object.fromEntries(
            Object.entries(defaults).map(([key, value]) => [
              key,
              saved[key] === undefined ? value : String(saved[key]),
            ]),
          ) as Form,
        );
        setAutoAnswer(
          saved.autoAnswer === undefined || Boolean(saved.autoAnswer),
        );
        setSavedEmail(saved.email || "");
        setReady(true);
      })
      .catch((error: unknown) => setError(String(error)));
  }, []);
  const save = async () => {
    const response = await fetch(`${portal.url}/firebase-config.json`, {
      cache: "no-store",
    });
    if (!response.ok)
      throw new Error("Couldn’t connect. Check internet and try again.");
    const runtimeFirebase = await response.json();
    if (
      !runtimeFirebase.apiKey ||
      runtimeFirebase.projectId !== firebase.projectId
    )
      throw new Error("Workspace configuration is invalid.");
    await Agent.configure(
      JSON.stringify({
        ...form,
        email: form.email.trim(),
        allowlist: normaliseList([form.allowlist, form.humanNumber].filter(Boolean).join(",")),
        answerOnly: normaliseList(form.answerOnly),
        dailyLimit: Number(form.dailyLimit),
        maxCallSeconds: Number(form.maxCallSeconds),
        startHour: Number(form.startHour),
        endHour: Number(form.endHour),
        simAccount: Number(form.simAccount),
        autoAnswer,
        firebase: { ...runtimeFirebase, ...androidFirebase },
      }),
    );
    setSavedEmail(form.email.trim());
    setForm((old) => ({ ...old, password: "", geminiKey: "" }));
  };
  return (
    <Context.Provider
      value={{
        form,
        set: (key, value) => setForm((old) => ({ ...old, [key]: value })),
        autoAnswer,
        setAutoAnswer,
        ready,
        savedEmail,
        save,
        error,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSetup() {
  const value = useContext(Context);
  if (!value) throw new Error("Setup unavailable");
  return value;
}
