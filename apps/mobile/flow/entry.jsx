// The website's FeralUI flow (Peach glow) as a standalone page for the app background WebView.
// Build: node scripts/build-flow-html.mjs → apps/mobile/src/flowHtml.ts
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import Flow from "../../dashboard/src/vendor/SolarFlare.jsx";

const root = createRoot(document.getElementById("f"));
const draw = (paused) =>
  root.render(createElement(Flow, { paused, style: { width: "100%", height: "100%", aspectRatio: "auto" } }));
draw(false);
// The app pauses it while backgrounded or when Reduce Motion is on.
window.setPaused = (paused) => draw(!!paused);
