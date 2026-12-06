// The website's FeralUI flow (Peach glow) as a standalone page.
// Rendered into apps/mobile/assets/flow.mp4 by scripts/render-flow-video.mjs (the app plays the video, not this).
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import Flow from "../../dashboard/src/vendor/SolarFlare.jsx";

const root = createRoot(document.getElementById("f"));
const draw = (paused) =>
  root.render(createElement(Flow, { paused, style: { width: "100%", height: "100%", aspectRatio: "auto" } }));
draw(false);
window.setPaused = (paused) => draw(!!paused);
