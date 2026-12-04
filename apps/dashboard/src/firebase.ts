import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import identifiers from "../../../config/firebase.json";
const config = {
  ...identifiers,
  ...(globalThis as any).__LINEKEEPER_FIREBASE__,
};
const app = config.apiKey ? initializeApp(config) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
