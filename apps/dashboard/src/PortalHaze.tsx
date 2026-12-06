import SolarFlare from "./vendor/SolarFlare.jsx";
// Owner-supplied FeralUI flow export (now the Peach glow palette); keeps its reduced-motion/tab guards.
// Mounted like the landing page: an absolutely filled host with explicit width and height, or it paints nothing.
export function PortalHaze({ strong = false }: { strong?: boolean }) {
  return (
    <div className={`portal-haze${strong ? " strong" : ""}`} aria-hidden="true">
      <div className="flow-host">
        <SolarFlare style={{ width: "100%", height: "100%", aspectRatio: "auto" }} />
      </div>
    </div>
  );
}
