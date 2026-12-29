import { useMemo, useState } from "react";
import { countryName } from "../lib/geo";
import type { HealthEntry, HealthView } from "../lib/streamHealth";
import type { Station } from "../lib/types";
import { healthView, useStore } from "../store/useStore";

const STATE_LABEL: Record<HealthView, string> = {
  ok: "On air",
  unknown: "Not checked",
  down: "Off air",
};
/** Stations that play come first, the ones that did not answer last. */
const RANK: Record<HealthView, number> = { ok: 0, unknown: 1, down: 2 };
const RECENT_SHOWN = 5;

export function StationsPage() {
  const stations = useStore((s) => s.stations);
  const recent = useStore((s) => s.recent);
  const health = useStore((s) => s.health);
  const currentId = useStore((s) => s.currentStationId);
  const selectStation = useStore((s) => s.selectStation);
  const [query, setQuery] = useState("");

  const searching = query.trim() !== "";

  const results = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];
    return stations
      .map((station) => ({ station, score: scoreStation(station, tokens) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((r) => r.station);
  }, [stations, query]);

  const recentStations = useMemo(() => {
    const byId = new Map(stations.map((station) => [station.id, station]));
    return recent.flatMap((id) => byId.get(id) ?? []).slice(0, RECENT_SHOWN);
  }, [stations, recent]);

  const byCountry = useMemo(() => {
    const groups = new Map<string, Station[]>();
    for (const station of stations) {
      const country = station.country || countryName(station.countryCode) || "Elsewhere";
      groups.set(country, [...(groups.get(country) ?? []), station]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([country, list]) => ({
        country,
        // Array.prototype.sort is stable: the catalogue's own order holds inside each state.
        list: [...list].sort(
          (a, b) => RANK[healthView(health, a.id)] - RANK[healthView(health, b.id)],
        ),
      }));
  }, [stations, health]);

  const rows = (list: Station[]) => (
    <ul className="rows">
      {list.map((station) => (
        <li key={station.id}>
          <StationRow
            station={station}
            health={health}
            current={station.id === currentId}
            onSelect={selectStation}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <main className="screen page">
      <header className="page-head">
        <h1>Stations</h1>
        <span className="num">{stations.length}</span>
      </header>

      <div className="field-group">
        <label htmlFor="station-search">Search by name, country or tag</label>
        <input
          id="station-search"
          className="field"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {searching ? (
        <section className="section first" aria-labelledby="results-title">
          <h2 id="results-title">
            <span>Results</span>
            <span className="num" role="status">
              {results.length}
            </span>
          </h2>
          {results.length > 0 ? (
            rows(results)
          ) : (
            <p>No station matches “{query.trim()}”. Try a country or a shorter word.</p>
          )}
        </section>
      ) : (
        <>
          {recentStations.length > 0 && (
            <section className="section first" aria-labelledby="recent-title">
              <h2 id="recent-title">Recently played</h2>
              {rows(recentStations)}
            </section>
          )}
          {byCountry.map(({ country, list }, index) => (
            <section
              key={country}
              className={index === 0 && recentStations.length === 0 ? "section first" : "section"}
              aria-label={country}
            >
              <h2>
                <span>{country}</span>
                <span className="num">{list.length}</span>
              </h2>
              {rows(list)}
            </section>
          ))}
        </>
      )}
    </main>
  );
}

function StationRow({
  station,
  health,
  current,
  onSelect,
}: {
  station: Station;
  health: Record<string, HealthEntry>;
  current: boolean;
  onSelect: (id: string) => void;
}) {
  const state = healthView(health, station.id);
  return (
    <button
      type="button"
      className="row station-row"
      data-health={state}
      aria-current={current ? "true" : undefined}
      onClick={() => onSelect(station.id)}
    >
      <span className="mark" data-health={state} aria-hidden="true" />
      <span className="names">
        <strong className="truncate">{station.name}</strong>
        <span className="truncate">{stationSubtitle(station)}</span>
      </span>
      {/* The mark is a shape; the words say the same thing to people who cannot see it. */}
      <span className={state === "down" ? "aside" : "visually-hidden"}>{STATE_LABEL[state]}</span>
    </button>
  );
}

function stationSubtitle(station: Station): string {
  if (station.editorialDescription) return station.editorialDescription;
  if (station.listeningMood) return station.listeningMood;
  if (station.regionDescription) return station.regionDescription;
  return [station.city, station.tags.slice(0, 3).join(", ")].filter(Boolean).join(" · ");
}

function scoreStation(s: Station, tokens: string[]): number {
  const name = s.name.toLowerCase();
  const country = s.country.toLowerCase();
  const tags = s.tags.join(" ").toLowerCase();
  let score = 0;
  for (const t of tokens) {
    let local = 0;
    if (name.startsWith(t)) local += 50;
    else if (name.includes(t)) local += 20;
    if (country.includes(t)) local += 12;
    if (s.countryCode.toLowerCase() === t) local += 30;
    if (tags.includes(t)) local += 6;
    if (local === 0) return 0;
    score += local;
  }
  return score + Math.min(15, s.votes / 200);
}
