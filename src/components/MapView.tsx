import { useMemo } from "react";
import { healthView, useStore } from "../store/useStore";
import type { HealthView } from "../lib/streamHealth";
import { GoogleMapBackground } from "./map/GoogleMapBackground";

const LEGEND: Array<[HealthView, string]> = [
  ["ok", "On air"],
  ["unknown", "Not checked"],
  ["down", "Off air"],
];

/** `hidden`: another screen lies over the map, so keep it out of the tab order and the reading order. */
export function MapView({ hidden = false }: { hidden?: boolean }) {
  const stations = useStore((s) => s.stations);
  const currentId = useStore((s) => s.currentStationId);
  const playbackStatus = useStore((s) => s.playbackStatus);
  const health = useStore((s) => s.health);
  const checking = useStore((s) => s.checking);
  const loading = useStore((s) => s.loading);
  const selectStation = useStore((s) => s.selectStation);

  const counts = useMemo(() => {
    const n: Record<HealthView, number> = { ok: 0, unknown: 0, down: 0 };
    for (const station of stations) n[healthView(health, station.id)] += 1;
    return n;
  }, [stations, health]);

  const status = loading
    ? "Loading stations"
    : checking
      ? `Checking ${checking.done} of ${checking.total}`
      : `${stations.length} stations`;

  return (
    <div className="map-screen" inert={hidden}>
      <header className="page-head">
        <h1 className="brand">
          {/* Decorative: the name beside it says what the app is. */}
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="28" height="28" />
          Radio Klassik
        </h1>
        <span className="num" role="status">
          {status}
        </span>
      </header>
      <div className="map-box">
        <GoogleMapBackground
          stations={stations}
          currentId={currentId}
          playbackStatus={playbackStatus}
          health={health}
          onSelectStation={selectStation}
        />
        {stations.length > 0 && (
          <ul className="legend" aria-label="Stations by state">
            {LEGEND.map(([state, label]) => (
              <li key={state}>
                <span className="mark" data-health={state} aria-hidden="true" />
                <span>{label}</span>
                <span className="num">{counts[state]}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
