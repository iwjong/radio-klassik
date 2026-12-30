import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AboutPage } from "./components/AboutPage";
import { Player } from "./components/Player";
import { StationsPage } from "./components/StationsPage";
import { TabBar, type Tab } from "./components/TabBar";
import { useStore } from "./store/useStore";
import { START_STATION_ID } from "./lib/curatedStations";
import {
  fetchClassicalStations,
  isAbortError,
  RadioBrowserError,
} from "./lib/radioBrowser";
import { probeAll } from "./lib/streamHealth";

const MapView = lazy(() =>
  import("./components/MapView").then((module) => ({
    default: module.MapView,
  })),
);

export default function App() {
  const setStations = useStore((s) => s.setStations);
  const setLoading = useStore((s) => s.setLoading);
  const setLoadError = useStore((s) => s.setLoadError);
  const setHealth = useStore((s) => s.setHealth);
  const setChecking = useStore((s) => s.setChecking);
  const loadError = useStore((s) => s.loadError);
  const loading = useStore((s) => s.loading);
  const stations = useStore((s) => s.stations);
  const checkRun = useStore((s) => s.checkRun);
  const showLegacyStreams = useStore((s) => s.showLegacyStreams);
  const requestIdRef = useRef(0);
  const [tab, setTab] = useState<Tab>("map");

  useEffect(() => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setLoadError(null);
    fetchClassicalStations({
      signal: controller.signal,
      includeLegacyStreams: showLegacyStreams,
    })
      .then((s) => {
        if (!active || requestId !== requestIdRef.current || s === null) return;
        setStations(s);
        setLoadError(null);
        // When the app opens it tunes to the station heard last, or to the start station the
        // first time. A browser that wants a tap before sound leaves it waiting on the play
        // button (Player.tsx).
        const { currentStationId, recent, selectStation } = useStore.getState();
        const last = recent.find((id) => s.some((station) => station.id === id));
        const start = s.find((station) =>
          last ? station.id === last : station.curatedStationId === START_STATION_ID,
        );
        if (start && !currentStationId) selectStation(start.id);
      })
      .catch((e: unknown) => {
        if (!active || requestId !== requestIdRef.current || isAbortError(e)) {
          return;
        }
        setLoadError(formatLoadError(e));
      })
      .finally(() => {
        if (active && requestId === requestIdRef.current) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [setStations, setLoading, setLoadError, showLegacyStreams]);

  // Open every stream that has no fresh answer yet, to learn which stations are on air.
  useEffect(() => {
    if (stations.length === 0) return;
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    // On a data-saving connection the check runs only when the listener asks for it.
    if (connection?.saveData && checkRun === 0) return;
    const { health, currentStationId } = useStore.getState();
    const targets = stations
      .filter((s) => !health[s.id] && s.id !== currentStationId)
      .map(({ id, url, hls }) => ({ id, url, hls }));
    if (targets.length === 0) return;

    const controller = new AbortController();
    setChecking({ done: 0, total: targets.length });
    void probeAll(targets, setHealth, {
      signal: controller.signal,
      onProgress: (done, total) => setChecking({ done, total }),
    }).finally(() => {
      if (!controller.signal.aborted) setChecking(null);
    });
    return () => {
      controller.abort();
      setChecking(null);
    };
  }, [stations, checkRun, setHealth, setChecking]);

  // Keyboard shortcuts between screens
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (
        e.target instanceof HTMLElement &&
        (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")
      ) {
        if (e.key === "Escape") e.target.blur();
        return;
      }
      if (e.key === "/" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        setTab("stations");
        requestAnimationFrame(() => document.getElementById("station-search")?.focus());
      } else if (e.key === "l" || e.key === "L") {
        setTab("stations");
      } else if (e.key === "Escape") {
        setTab("map");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const empty = !loading && stations.length === 0;

  return (
    <>
      <div className="stage">
        <Suspense fallback={null}>
          <MapView hidden={tab !== "map"} />
        </Suspense>
        {empty && tab === "map" && (
          <div className="map-fallback" role="alert">
            <div className="stack">
              <h2>{loadError ? "Could not load the stations" : "No stations found"}</h2>
              <p>
                {loadError ??
                  "Radio Browser answered, but no station passed the classical filter."}
              </p>
              <div className="actions" style={{ justifyContent: "center" }}>
                <button type="button" className="btn" onClick={() => location.reload()}>
                  Try again
                </button>
              </div>
            </div>
          </div>
        )}
        {tab === "stations" && <StationsPage />}
        {tab === "about" && <AboutPage />}
      </div>
      <Player />
      <TabBar tab={tab} onChange={setTab} />
    </>
  );
}

function formatLoadError(error: unknown): string {
  if (error instanceof RadioBrowserError && error.failures.length > 0) {
    const reasons = Array.from(
      new Set(error.failures.map((failure) => failure.reason)),
    ).join(", ");
    return `${error.message} Mirror failures: ${reasons}.`;
  }
  return error instanceof Error
    ? error.message
    : "Could not reach Radio Browser. Try again later.";
}
