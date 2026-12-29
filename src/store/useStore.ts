import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Station } from "../lib/types";
import {
  freshEntries,
  type Health,
  type HealthEntry,
  type HealthView,
} from "../lib/streamHealth";

export type PlaybackStatus =
  | "idle"
  | "loading"
  | "playing"
  | "paused"
  | "error";

interface PersistedState {
  recent: string[];
  volume: number;
  showLegacyStreams: boolean;
  /** Filtered noise between stations (lib/tuner.ts). */
  tuningSound: boolean;
  /** Whether each stream answered in this browser, by station id (lib/streamHealth.ts). */
  health: Record<string, HealthEntry>;
}

/** Live label for the selected station’s map marker (now-playing); not persisted. */
export interface MapLiveLabelState {
  stationId: string | null;
  /** Single-line summary (tooltip / fallback); not persisted. */
  line: string;
  /** When both are set with `line`, the active marker shows composer then work in two lines. */
  composerLine?: string | null;
  titleLine?: string | null;
}

interface State extends PersistedState {
  stations: Station[];
  loading: boolean;
  loadError: string | null;
  currentStationId: string | null;
  playbackStatus: PlaybackStatus;
  mapLiveLabel: MapLiveLabelState;
  /** Progress of the background stream check, or null when none runs. */
  checking: { done: number; total: number } | null;
  /** Goes up by one each time the user asks to check every station again. */
  checkRun: number;

  setStations: (stations: Station[]) => void;
  setLoadError: (msg: string | null) => void;
  setLoading: (v: boolean) => void;
  selectStation: (id: string | null) => void;
  setPlaybackStatus: (s: PlaybackStatus) => void;
  setMapLiveLabel: (v: MapLiveLabelState) => void;
  setVolume: (v: number) => void;
  setShowLegacyStreams: (v: boolean) => void;
  setTuningSound: (v: boolean) => void;
  setHealth: (id: string, health: Health) => void;
  setChecking: (v: { done: number; total: number } | null) => void;
  recheckAll: () => void;
  pushRecent: (id: string) => void;
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      stations: [],
      loading: true,
      loadError: null,
      currentStationId: null,
      playbackStatus: "idle",
      checking: null,
      checkRun: 0,

      recent: [],
      volume: 0.8,
      showLegacyStreams: false,
      tuningSound: true,
      health: {},
      mapLiveLabel: { stationId: null, line: "" },

      setStations: (stations) => set({ stations }),
      setLoadError: (msg) => set({ loadError: msg }),
      setLoading: (v) => set({ loading: v }),
      selectStation: (id) => set({ currentStationId: id }),
      setPlaybackStatus: (s) => set({ playbackStatus: s }),
      setMapLiveLabel: (v) => set({ mapLiveLabel: v }),
      setVolume: (v) => set({ volume: Math.max(0, Math.min(1, v)) }),
      setShowLegacyStreams: (v) => set({ showLegacyStreams: v }),
      setTuningSound: (v) => set({ tuningSound: v }),
      setHealth: (id, health) =>
        set({ health: { ...get().health, [id]: { s: health, t: Date.now() } } }),
      setChecking: (v) => set({ checking: v }),
      recheckAll: () => set({ health: {}, checkRun: get().checkRun + 1 }),
      pushRecent: (id) => {
        const cur = get().recent.filter((x) => x !== id);
        set({ recent: [id, ...cur].slice(0, 30) });
      },
    }),
    {
      name: "radio-klassik-v1",
      partialize: (s): PersistedState => ({
        recent: s.recent,
        volume: s.volume,
        showLegacyStreams: s.showLegacyStreams,
        tuningSound: s.tuningSound,
        health: s.health,
      }),
      // Answers older than their time to live are dropped once, when the app starts.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<PersistedState>;
        return {
          ...current,
          ...saved,
          health: freshEntries(saved.health ?? {}, Date.now()),
        };
      },
    },
  ),
);

export function useCurrentStation(): Station | null {
  return useStore((s) =>
    s.currentStationId
      ? s.stations.find((st) => st.id === s.currentStationId) ?? null
      : null,
  );
}

export function healthView(
  health: Record<string, HealthEntry>,
  stationId: string,
): HealthView {
  return health[stationId]?.s ?? "unknown";
}
