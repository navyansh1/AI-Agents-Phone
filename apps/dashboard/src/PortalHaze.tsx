import { useEffect, useRef } from "react";
import { mountFlowVideo } from "./flow/video";

// The Peach glow background, the same video loop as the landing page and the app (src/flow/video.ts).
export function PortalHaze({ strong = false }: { strong?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => (host.current ? mountFlowVideo(host.current) : undefined), []);
  return (
    <div className={`portal-haze${strong ? " strong" : ""}`} aria-hidden="true">
      <div className="flow-host" ref={host} />
    </div>
  );
}
