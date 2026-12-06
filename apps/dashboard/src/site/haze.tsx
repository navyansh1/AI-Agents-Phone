import { createElement } from "react";
import { createRoot } from "react-dom/client";
import Flow from "../vendor/SolarFlare.jsx";

/** Mounts the animated Peach glow flow behind the landing page; the CSS haze shows until it is ready. */
export function mountHaze(host: HTMLElement) {
  createRoot(host).render(createElement(Flow, { style: { width: "100%", height: "100%", aspectRatio: "auto" } }));
  requestAnimationFrame(() => host.classList.add("ready"));
}
