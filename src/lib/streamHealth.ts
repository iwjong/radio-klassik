/**
 * Whether a station's stream can be reached from this browser.
 *
 * Radio Browser's own `lastcheckok` flag is checked from its servers, so a stream it calls
 * alive can still fail here (HLS without browser support, a block by region, a dead host).
 * The app therefore opens each stream itself and remembers the answer for a while.
 */

export type Health = "ok" | "down";
/** What a screen shows: a station nobody has checked yet is "unknown", never "ok". */
export type HealthView = Health | "unknown";

export interface HealthEntry {
  s: Health;
  /** When it was checked, in ms since the epoch. */
  t: number;
}

export type ProbeResult = Health | "timeout";

export interface ProbeTarget {
  id: string;
  url: string;
  hls: boolean;
}

/** A stream that answered is trusted for a day; one that failed is tried again after six hours. */
export const OK_TTL_MS = 24 * 60 * 60 * 1000;
export const DOWN_TTL_MS = 6 * 60 * 60 * 1000;
const PROBE_TIMEOUT_MS = 12_000;

export function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(url);
}

/** Drop answers that are too old to trust. */
export function freshEntries(
  all: Record<string, HealthEntry>,
  now: number,
): Record<string, HealthEntry> {
  const fresh: Record<string, HealthEntry> = {};
  for (const [id, entry] of Object.entries(all)) {
    const ttl = entry.s === "ok" ? OK_TTL_MS : DOWN_TTL_MS;
    if (now - entry.t < ttl) fresh[id] = entry;
  }
  return fresh;
}

/** True when the browser plays HLS by itself (Safari, recent Chrome); otherwise hls.js does it. */
export function playsHlsNatively(audio: HTMLMediaElement): boolean {
  return audio.canPlayType("application/vnd.apple.mpegurl") !== "";
}

/** Open one stream far enough to learn that it is audio, then let go of it. */
export function probeStream(
  target: ProbeTarget,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<ProbeResult> {
  if (location.protocol === "https:" && target.url.startsWith("http:")) {
    return Promise.resolve("down"); // mixed content: the browser will refuse it
  }
  const audio = new Audio();
  if (target.hls && !playsHlsNatively(audio)) {
    // hls.js reads the playlist with fetch, so the same fetch tells us what it would find.
    return fetch(target.url, { signal: AbortSignal.timeout(timeoutMs) }).then(
      (res) => {
        void res.body?.cancel();
        return res.ok ? "ok" : "down";
      },
      (error: unknown) =>
        error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "down",
    );
  }
  return new Promise((resolve) => {
    const done = (result: ProbeResult) => {
      window.clearTimeout(timer);
      audio.removeAttribute("src");
      audio.load(); // stops the download
      resolve(result);
    };
    const timer = window.setTimeout(() => done("timeout"), timeoutMs);
    audio.preload = "metadata";
    audio.muted = true;
    audio.addEventListener("loadedmetadata", () => done("ok"), { once: true });
    audio.addEventListener("error", () => done("down"), { once: true });
    audio.src = target.url;
  });
}

/**
 * Check many streams, a few at a time.
 *
 * A timeout only counts as "down" once some other stream has answered: iOS Safari loads no
 * media before a tap, so there every probe times out and nothing may be marked off air.
 */
export async function probeAll(
  targets: ProbeTarget[],
  onResult: (id: string, health: Health) => void,
  opts: {
    signal?: AbortSignal;
    concurrency?: number;
    onProgress?: (done: number, total: number) => void;
    probe?: (target: ProbeTarget) => Promise<ProbeResult>;
  } = {},
): Promise<void> {
  const probe = opts.probe ?? probeStream;
  let next = 0;
  let done = 0;
  let probingWorks = false;
  const timedOut: string[] = [];

  async function worker() {
    while (next < targets.length && !opts.signal?.aborted) {
      const target = targets[next++];
      const result = await probe(target);
      if (opts.signal?.aborted) return;
      if (result === "timeout") {
        if (probingWorks) onResult(target.id, "down");
        else timedOut.push(target.id);
      } else {
        if (result === "ok" && !probingWorks) {
          probingWorks = true;
          for (const id of timedOut.splice(0)) onResult(id, "down");
        }
        onResult(target.id, result);
      }
      done += 1;
      opts.onProgress?.(done, targets.length);
    }
  }

  await Promise.all(Array.from({ length: opts.concurrency ?? 4 }, worker));
}
