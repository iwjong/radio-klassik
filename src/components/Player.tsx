import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Hls from "hls.js";
import { ArrowSquareOut } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import { CaretDown } from "@phosphor-icons/react/dist/csr/CaretDown";
import { CaretUp } from "@phosphor-icons/react/dist/csr/CaretUp";
import { Pause } from "@phosphor-icons/react/dist/csr/Pause";
import { Play } from "@phosphor-icons/react/dist/csr/Play";
import { SkipBack } from "@phosphor-icons/react/dist/csr/SkipBack";
import { SkipForward } from "@phosphor-icons/react/dist/csr/SkipForward";
import { healthView, useCurrentStation, useStore } from "../store/useStore";
import { reportClick } from "../lib/radioBrowser";
import { countryName } from "../lib/geo";
import { useNowPlaying } from "../hooks/useNowPlaying";
import {
  METADATA_PACING_HOLD_MS,
  createMetadataPacingState,
  getMetadataDisplayKey,
  getNowPlayingPrimaryMapLine,
  resolveMetadataPacingTransition,
  type NowPlayingMetadata,
  type MetadataPacingState,
} from "../lib/metadata";
import { getListeningPresentation } from "../lib/listeningPresentation";
import { playsHlsNatively } from "../lib/streamHealth";
import { preloadTuner, startStatic, stopStatic, unlockTuner } from "../lib/tuner";
import type { Station } from "../lib/types";

/** A stream that gives no sound for this long is off air. */
const STALL_MS = 15_000;

export function Player() {
  const station = useCurrentStation();
  const status = useStore((s) => s.playbackStatus);
  const volume = useStore((s) => s.volume);
  const health = useStore((s) => s.health);
  const tuningSound = useStore((s) => s.tuningSound);
  const setStatus = useStore((s) => s.setPlaybackStatus);
  const setVolume = useStore((s) => s.setVolume);
  const setHealth = useStore((s) => s.setHealth);
  const pushRecent = useStore((s) => s.pushRecent);
  const selectStation = useStore((s) => s.selectStation);
  const stations = useStore((s) => s.stations);
  const setMapLiveLabel = useStore((s) => s.setMapLiveLabel);
  const meta = usePacedMetadata(useNowPlaying(station));

  const [open, setOpen] = useState(false);
  /** Goes up by one when the listener asks to try a silent stream again. */
  const [attempt, setAttempt] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const country = station ? station.country || countryName(station.countryCode) || "" : "";
  const presentation = useMemo(
    () => getListeningPresentation(station, status, country),
    [station, status, country],
  );

  const togglePlay = useCallback(() => {
    const a = audioRef.current;
    if (!a || !station) return;
    if (status === "error") {
      setAttempt((n) => n + 1);
    } else if (a.paused) {
      a.play().catch((error: unknown) => {
        if (!isPlayInterrupted(error) && !isPlayRefused(error)) setStatus("error");
      });
    } else {
      a.pause();
    }
  }, [station, status, setStatus]);

  /** Previous or next station, passing over the ones that are off air. */
  const nextStation = useCallback(
    (dir: 1 | -1) => {
      const currentId = station?.id ?? null;
      const playable = stations.filter(
        (s) => s.id === currentId || healthView(health, s.id) !== "down",
      );
      if (!playable.length) return;
      const idx = playable.findIndex((s) => s.id === currentId);
      const nextIdx = idx < 0 ? 0 : (idx + dir + playable.length) % playable.length;
      selectStation(playable[nextIdx].id);
    },
    [health, selectStation, station?.id, stations],
  );

  const stationId = station?.id ?? null;
  const streamUrl = station?.url ?? "";
  const isHls = station?.hls ?? false;

  useEffect(() => {
    if (!stationId) {
      setMapLiveLabel({ stationId: null, line: "", composerLine: null, titleLine: null });
      return;
    }
    const name = station?.name?.trim() ? station.name : "Station";
    const line = getNowPlayingPrimaryMapLine(meta, name);
    if (meta?.workTitle?.trim()) {
      setMapLiveLabel({
        stationId,
        line,
        composerLine: meta.composer?.trim() || name,
        titleLine: meta.workTitle.trim(),
      });
    } else {
      setMapLiveLabel({ stationId, line, composerLine: null, titleLine: null });
    }
  }, [stationId, station?.name, meta, setMapLiveLabel]);

  // Mount audio element once
  useEffect(() => {
    const a = new Audio();
    a.preload = "none";
    audioRef.current = a;
    return () => {
      a.pause();
      a.src = "";
      audioRef.current = null;
    };
  }, []);

  // Bind stream by stable id + url only — `station` object identity churns whenever
  // `stations[]` is replaced (same station, new object) and must not restart playback.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;

    if (!stationId || !streamUrl) {
      a.pause();
      a.removeAttribute("src");
      setStatus("idle");
      return;
    }

    let cancelled = false;
    /** After the first `playing`, a short `waiting` no longer changes the status: streams stutter. */
    let established = false;
    let hls: Hls | null = null;
    let pauseDebounceId: number | undefined;
    let stallId: number | undefined;

    const fail = () => {
      window.clearTimeout(stallId);
      setStatus("error");
      setHealth(stationId, "down");
    };
    const armStall = () => {
      window.clearTimeout(stallId);
      stallId = window.setTimeout(() => {
        if (!a.paused) fail();
        else if (!established) setStatus("paused");
      }, STALL_MS);
    };

    setStatus("loading");
    a.pause();
    if (isMixedContentBlocked(streamUrl)) {
      a.removeAttribute("src");
      fail();
      return;
    }

    const onPlaying = () => {
      window.clearTimeout(pauseDebounceId);
      window.clearTimeout(stallId);
      established = true;
      setStatus("playing");
      setHealth(stationId, "ok");
    };
    const onPause = () => {
      if (a.ended || a.readyState < 2) return;
      window.clearTimeout(pauseDebounceId);
      pauseDebounceId = window.setTimeout(() => {
        if (a.paused && !a.ended) setStatus("paused");
      }, 160);
    };
    const onWaiting = () => {
      if (established) armStall();
    };
    a.addEventListener("playing", onPlaying);
    a.addEventListener("pause", onPause);
    a.addEventListener("waiting", onWaiting);
    a.addEventListener("error", fail);
    a.addEventListener("ended", fail);

    const start = () => {
      a.play().then(
        () => {
          if (cancelled) return;
          pushRecent(stationId);
          void reportClick(stationId);
        },
        (error: unknown) => {
          if (cancelled || isPlayInterrupted(error)) return;
          if (isPlayRefused(error)) {
            // The browser wants a tap first: wait for the play button.
            window.clearTimeout(stallId);
            setStatus("paused");
          } else {
            fail();
          }
        },
      );
    };

    armStall();
    if (isHls && !playsHlsNatively(a)) {
      import("hls.js").then(
        ({ default: HlsPlayer }) => {
          if (cancelled) return;
          if (!HlsPlayer.isSupported()) return fail();
          hls = new HlsPlayer();
          hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
            if (data.fatal) fail();
          });
          hls.loadSource(streamUrl);
          hls.attachMedia(a);
          start();
        },
        () => {
          if (!cancelled) fail();
        },
      );
    } else {
      a.src = streamUrl;
      a.load();
      start();
    }

    return () => {
      cancelled = true;
      window.clearTimeout(pauseDebounceId);
      window.clearTimeout(stallId);
      a.removeEventListener("playing", onPlaying);
      a.removeEventListener("pause", onPause);
      a.removeEventListener("waiting", onWaiting);
      a.removeEventListener("error", fail);
      a.removeEventListener("ended", fail);
      hls?.destroy();
    };
  }, [stationId, streamUrl, isHls, attempt, pushRecent, setHealth, setStatus]);

  // Volume sync
  useEffect(() => {
    const a = audioRef.current;
    if (a) a.volume = volume;
  }, [volume]);

  // Static between stations (lib/tuner.ts). The AudioContext opens on the first tap or key.
  useEffect(() => {
    if (tuningSound) preloadTuner();
  }, [tuningSound]);
  useEffect(() => {
    window.addEventListener("pointerdown", unlockTuner, true);
    window.addEventListener("keydown", unlockTuner, true);
    return () => {
      window.removeEventListener("pointerdown", unlockTuner, true);
      window.removeEventListener("keydown", unlockTuner, true);
    };
  }, []);
  useEffect(() => {
    if (status === "loading" && tuningSound) startStatic(volume);
    else stopStatic();
  }, [status, tuningSound, volume]);

  // Lock screen and headset buttons
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = station
      ? new MediaMetadata({
          title: meta?.workTitle || station.name,
          artist: meta?.composer || country,
          album: station.name,
        })
      : null;
    navigator.mediaSession.playbackState =
      status === "playing" ? "playing" : status === "paused" ? "paused" : "none";
  }, [station, meta, country, status]);
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const handlers: Array<[MediaSessionAction, () => void]> = [
      ["play", togglePlay],
      ["pause", togglePlay],
      ["previoustrack", () => nextStation(-1)],
      ["nexttrack", () => nextStation(1)],
    ];
    for (const [action, handler] of handlers) {
      navigator.mediaSession.setActionHandler(action, handler);
    }
    return () => {
      for (const [action] of handlers) navigator.mediaSession.setActionHandler(action, null);
    };
  }, [togglePlay, nextStation]);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.code === "Space") {
        if (target?.closest("button, a")) return; // Space presses the control that has focus
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowRight") {
        nextStation(1);
      } else if (e.code === "ArrowLeft") {
        nextStation(-1);
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        setVolume(volume + 0.05);
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        setVolume(volume - 0.05);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nextStation, setVolume, togglePlay, volume]);

  const waiting = status === "loading" || status === "error";
  const title = meta ? meta.composer || station?.name : presentation.title;
  const subtitle = meta?.workTitle || (waiting ? presentation.detail : presentation.subtitle);
  const info = (
    <>
      <span className="dock-state">
        <span
          className="mark"
          data-health={station ? healthView(health, station.id) : "unknown"}
          aria-hidden="true"
        />
        <span className="truncate">
          {meta && station ? `${presentation.stateLabel} · ${station.name}` : presentation.stateLabel}
        </span>
        {station &&
          (open ? (
            <CaretDown size={14} weight="bold" aria-hidden="true" />
          ) : (
            <CaretUp size={14} weight="bold" aria-hidden="true" />
          ))}
      </span>
      <strong className="truncate">{title}</strong>
      <span className="truncate">{subtitle}</span>
    </>
  );

  return (
    <section className="dock" aria-label="Player">
      <p className="visually-hidden" role="status">
        {station ? `${presentation.stateLabel}: ${station.name}` : ""}
      </p>
      <div className="dock-main">
        {station ? (
          <button
            type="button"
            className="dock-info"
            aria-expanded={open}
            aria-controls={open ? "dock-more" : undefined}
            onClick={() => setOpen((v) => !v)}
          >
            {info}
          </button>
        ) : (
          <div className="dock-info">{info}</div>
        )}
        <div className="dock-controls">
          <button
            type="button"
            className="btn-icon"
            aria-label="Previous station"
            disabled={stations.length === 0}
            onClick={() => nextStation(-1)}
          >
            <SkipBack size={20} weight="fill" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="btn-icon outlined play"
            aria-label={status === "playing" ? "Pause" : status === "error" ? "Try again" : "Play"}
            aria-busy={status === "loading"}
            disabled={!station}
            onClick={togglePlay}
          >
            {status === "playing" ? (
              <Pause size={24} weight="fill" aria-hidden="true" />
            ) : (
              <Play size={24} weight="fill" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label="Next station"
            disabled={stations.length === 0}
            onClick={() => nextStation(1)}
          >
            <SkipForward size={20} weight="fill" aria-hidden="true" />
          </button>
        </div>
      </div>

      {open && station && (
        <div className="dock-more" id="dock-more">
          <h2 className="now">{meta?.workTitle || station.name}</h2>
          {status === "error" && <p>{presentation.detail}</p>}
          {(station.editorialDescription || station.regionDescription) && (
            <p>{station.editorialDescription || station.regionDescription}</p>
          )}
          <dl className="facts">
            {stationFacts(station, meta, country).map(([label, value]) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </Fragment>
            ))}
          </dl>
          <div className="field-group">
            <label htmlFor="volume">Volume</label>
            <input
              id="volume"
              className="range"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
            />
          </div>
          {/^https?:/.test(station.homepage) && (
            <div className="actions">
              <a className="btn" href={station.homepage} target="_blank" rel="noreferrer">
                Station website
                <ArrowSquareOut size={16} aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Label and value pairs for the open dock; a pair with no value is left out. */
function stationFacts(
  station: Station,
  meta: NowPlayingMetadata | null,
  country: string,
): Array<[string, string]> {
  const performer = [
    meta?.orchestra,
    meta?.soloist,
    meta?.conductor ? `cond. ${meta.conductor}` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  const stream = [
    station.codec,
    station.bitrate ? `${station.bitrate} kbps` : "",
    station.hls ? "HLS" : "",
    station.isSecureStream ? "" : "plain HTTP",
  ]
    .filter(Boolean)
    .join(" · ");
  const facts: Array<[string, string | undefined]> = [
    ["Composer", meta?.workTitle ? meta.composer : undefined],
    ["Movement", meta?.movement],
    ["Performer", performer || meta?.performer],
    ["Station", meta?.workTitle ? station.name : undefined],
    ["Place", [station.city, country].filter(Boolean).join(", ")],
    ["Stream", stream],
  ];
  return facts.filter((fact): fact is [string, string] => Boolean(fact[1]));
}

function usePacedMetadata(incoming: NowPlayingMetadata | null): NowPlayingMetadata | null {
  const incomingKey = useMemo(() => getMetadataDisplayKey(incoming), [incoming]);
  const [pacing, setPacing] = useState<MetadataPacingState>(() =>
    createMetadataPacingState(incoming),
  );

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setPacing((current) =>
        resolveMetadataPacingTransition(current, incoming, Date.now()),
      );
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [incoming, incomingKey]);

  useEffect(() => {
    if (pacing.phase !== "holding" || !pacing.pending) return;
    const remaining = Math.max(
      0,
      METADATA_PACING_HOLD_MS - (Date.now() - pacing.changedAt),
    );
    const timeoutId = window.setTimeout(() => {
      setPacing((current) =>
        resolveMetadataPacingTransition(current, pacing.pending, Date.now()),
      );
    }, remaining);
    return () => window.clearTimeout(timeoutId);
  }, [pacing.changedAt, pacing.pending, pacing.phase]);

  return pacing.visible;
}

/** `play()` was cut short by a pause or a new stream: not a failure. */
function isPlayInterrupted(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

/** The browser refuses sound before a tap. */
function isPlayRefused(error: unknown): boolean {
  return error instanceof DOMException && error.name === "NotAllowedError";
}

function isMixedContentBlocked(url: string): boolean {
  return window.location.protocol === "https:" && url.startsWith("http:");
}
