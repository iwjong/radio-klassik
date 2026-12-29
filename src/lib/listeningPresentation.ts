import type { PlaybackStatus } from "../store/useStore";
import type { Station } from "./types";

export interface ListeningPresentation {
  stateLabel: string;
  title: string;
  subtitle: string;
  detail: string;
}

export function getListeningPresentation(
  station: Station | null,
  status: PlaybackStatus,
  countryLabel = "",
): ListeningPresentation {
  if (!station) {
    return {
      stateLabel: "Nothing playing",
      title: "Choose a station",
      subtitle: "Tap a square on the map.",
      detail: "",
    };
  }

  const subtitle =
    station.editorialDescription ||
    station.listeningMood ||
    countryLabel ||
    "Curated classical stream";

  return {
    stateLabel: playbackStateLabel(status, station),
    title: station.name,
    subtitle: station.verified ? `${subtitle} · Verified` : subtitle,
    detail: stationDetail(station, status),
  };
}

function playbackStateLabel(status: PlaybackStatus, station: Station): string {
  if (status === "loading") return "Tuning in";
  if (status === "playing") return "On air";
  if (status === "paused") return "Paused";
  if (status === "error") {
    return station.isSecureStream ? "Off air" : "Legacy stream blocked";
  }
  return "Ready";
}

function stationDetail(station: Station, status: PlaybackStatus): string {
  if (status === "loading") return "Opening the stream";
  if (status === "error") {
    return station.isSecureStream
      ? "The stream did not answer. Try another station; this one is checked again in six hours."
      : "This station streams over plain HTTP, which a secure page may not play.";
  }

  return (
    station.listeningMood ||
    station.regionDescription ||
    station.atmosphereHint ||
    technicalDetail(station)
  );
}

function technicalDetail(station: Station): string {
  return [
    station.bitrate ? `${station.bitrate} kbps` : "",
    station.codec,
    station.isSecureStream ? "" : "Legacy HTTP",
  ]
    .filter(Boolean)
    .join(" · ");
}
