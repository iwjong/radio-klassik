import { describe, expect, it } from "vitest";
import {
  DOWN_TTL_MS,
  OK_TTL_MS,
  freshEntries,
  isHlsUrl,
  probeAll,
  type Health,
  type ProbeResult,
  type ProbeTarget,
} from "./streamHealth";

const target = (id: string): ProbeTarget => ({ id, url: `https://example.com/${id}`, hls: false });

async function run(results: Record<string, ProbeResult>) {
  const seen: Record<string, Health> = {};
  await probeAll(
    Object.keys(results).map(target),
    (id, health) => {
      seen[id] = health;
    },
    { concurrency: 1, probe: (t) => Promise.resolve(results[t.id]) },
  );
  return seen;
}

describe("stream health", () => {
  it("keeps an answer only while it is fresh", () => {
    const now = 1_000_000_000;
    expect(
      freshEntries(
        {
          ok: { s: "ok", t: now - OK_TTL_MS + 1 },
          oldOk: { s: "ok", t: now - OK_TTL_MS },
          down: { s: "down", t: now - DOWN_TTL_MS + 1 },
          oldDown: { s: "down", t: now - DOWN_TTL_MS },
        },
        now,
      ),
    ).toEqual({
      ok: { s: "ok", t: now - OK_TTL_MS + 1 },
      down: { s: "down", t: now - DOWN_TTL_MS + 1 },
    });
  });

  it("recognises HLS playlists by their URL", () => {
    expect(isHlsUrl("https://a.example/live/master.m3u8?source=web")).toBe(true);
    expect(isHlsUrl("https://a.example/stream.mp3")).toBe(false);
  });

  it("counts a timeout as off air once another stream has answered", async () => {
    expect(await run({ a: "timeout", b: "ok", c: "timeout", d: "down" })).toEqual({
      a: "down",
      b: "ok",
      c: "down",
      d: "down",
    });
  });

  it("marks nothing off air when no stream answers at all", async () => {
    expect(await run({ a: "timeout", b: "timeout" })).toEqual({});
  });
});
