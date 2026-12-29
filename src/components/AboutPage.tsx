import { Fragment, useMemo } from "react";
import logo from "../assets/logo.svg";
import { getTopBarQuote } from "../lib/musicQuotes";
import type { HealthView } from "../lib/streamHealth";
import { healthView, useStore } from "../store/useStore";

const SHORTCUTS: Array<[string, string]> = [
  ["Space", "Play or pause"],
  ["← →", "Previous or next station"],
  ["↑ ↓", "Volume"],
  ["/ or S", "Search stations"],
  ["L", "Stations"],
  ["Esc", "Back to the map"],
];

const CREDITS: Array<{ role: string; name: string; href: string; licence?: string }> = [
  { role: "Station data", name: "Radio Browser", href: "https://www.radio-browser.info/" },
  { role: "Map", name: "Google Maps Platform", href: "https://mapsplatform.google.com/" },
  {
    role: "HLS playback",
    name: "hls.js",
    href: "https://github.com/video-dev/hls.js",
    licence: "Apache-2.0",
  },
  { role: "Tuning sound", name: "Tone.js", href: "https://tonejs.github.io/", licence: "MIT" },
  { role: "Icons", name: "Phosphor Icons", href: "https://phosphoricons.com/", licence: "MIT" },
  {
    role: "Typeface",
    name: "Schibsted Grotesk",
    href: "https://github.com/schibsted/schibsted-grotesk",
    licence: "SIL OFL 1.1",
  },
  { role: "Interface", name: "React", href: "https://react.dev/", licence: "MIT" },
  { role: "State", name: "Zustand", href: "https://github.com/pmndrs/zustand", licence: "MIT" },
  { role: "Build", name: "Vite", href: "https://vite.dev/", licence: "MIT" },
  { role: "Design rules", name: "Incipit", href: "https://github.com/iwjong/incipit" },
];

export function AboutPage() {
  const stations = useStore((s) => s.stations);
  const health = useStore((s) => s.health);
  const checking = useStore((s) => s.checking);
  const recheckAll = useStore((s) => s.recheckAll);
  const tuningSound = useStore((s) => s.tuningSound);
  const setTuningSound = useStore((s) => s.setTuningSound);
  const showLegacyStreams = useStore((s) => s.showLegacyStreams);
  const setShowLegacyStreams = useStore((s) => s.setShowLegacyStreams);
  const quote = getTopBarQuote();

  const counts = useMemo(() => {
    const n: Record<HealthView, number> = { ok: 0, unknown: 0, down: 0 };
    for (const station of stations) n[healthView(health, station.id)] += 1;
    return n;
  }, [stations, health]);

  return (
    <main className="screen page">
      <header className="page-head">
        <h1>About</h1>
      </header>

      <div className="stack">
        <img src={logo} alt="Radio Klassik" width="96" height="96" />
        <p>
          A classical radio station explorer, built by a designer who loves classical music.
        </p>
        <p>
          Made by{" "}
          <a href="https://www.threads.com/@iwjong" target="_blank" rel="noreferrer">
            iwjong
          </a>
          . Bug reports: <a href="mailto:inwon@freninc.com">inwon@freninc.com</a>
        </p>
      </div>

      <section className="section" aria-labelledby="check-title">
        <h2 id="check-title">Station check</h2>
        <p>
          This browser opens each stream once to hear whether it answers. A stream that answers
          counts as on air for a day. One that does not gets a small square, is marked off air, and is tried
          again after six hours.
        </p>
        <dl className="facts num">
          <dt>On air</dt>
          <dd>{counts.ok}</dd>
          <dt>Off air</dt>
          <dd>{counts.down}</dd>
          <dt>Not checked</dt>
          <dd>{counts.unknown}</dd>
        </dl>
        <div className="actions">
          <button type="button" className="btn" disabled={checking !== null} onClick={recheckAll}>
            Check all stations again
          </button>
        </div>
        <p className="num" role="status">
          {checking ? `Checking ${checking.done} of ${checking.total}` : ""}
        </p>
      </section>

      <section className="section" aria-labelledby="settings-title">
        <h2 id="settings-title">Settings</h2>
        <ul className="rows">
          <li className="row">
            <span className="grow" id="tuning-label">
              Tuning sound between stations
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={tuningSound}
              aria-labelledby="tuning-label"
              onClick={() => setTuningSound(!tuningSound)}
            />
          </li>
          <li className="row">
            <span className="grow" id="legacy-label">
              Include plain HTTP streams, which a secure page may not play
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={showLegacyStreams}
              aria-labelledby="legacy-label"
              onClick={() => setShowLegacyStreams(!showLegacyStreams)}
            />
          </li>
        </ul>
      </section>

      <section className="section" aria-labelledby="keys-title">
        <h2 id="keys-title">Keyboard</h2>
        <dl className="facts">
          {SHORTCUTS.map(([keys, action]) => (
            <Fragment key={keys}>
              <dt>
                <kbd>{keys}</kbd>
              </dt>
              <dd>{action}</dd>
            </Fragment>
          ))}
        </dl>
      </section>

      <section className="section" aria-labelledby="quote-title">
        <h2 id="quote-title">A line about music</h2>
        <figure className="quote">
          <blockquote>“{quote.text}”</blockquote>
          <figcaption>{quote.author}</figcaption>
        </figure>
        <p>
          <a href={`${import.meta.env.BASE_URL}quote-generator.html`}>All quotes</a>
        </p>
      </section>

      <section className="section" aria-labelledby="credits-title">
        <h2 id="credits-title">Credits</h2>
        <ul className="rows">
          {CREDITS.map(({ role, name, href, licence }) => (
            <li className="row" key={name}>
              <span className="grow">
                <strong>{role}</strong>
                <br />
                <a href={href} target="_blank" rel="noreferrer">
                  {name}
                </a>
              </span>
              {licence && <span>{licence}</span>}
            </li>
          ))}
        </ul>
        <p>Each station’s stream belongs to its broadcaster.</p>
      </section>
    </main>
  );
}
