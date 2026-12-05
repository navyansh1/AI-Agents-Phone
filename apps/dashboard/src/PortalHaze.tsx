import SolarFlare from "./vendor/SolarFlare.jsx";
// Owner-supplied FeralUI Solar flare export; keeps its reduced-motion/tab guards.
export function PortalHaze() {
  return (
    <div className="portal-haze" aria-hidden="true">
      <SolarFlare style={{ height: "100%", aspectRatio: "auto" }} />
    </div>
  );
}
