import type { HealthView } from "../../lib/streamHealth";
import type { GoogleLatLngLiteral, GoogleMapInstance, GoogleMapsApi } from "./googleMapsTypes";

export interface StationMarkerVisual {
  /** First line of the label: the station, or the composer when the stream says what plays. */
  displayText: string;
  /** Second line: the work that plays. */
  secondLine?: string | null;
  /** The selected station: a larger square and a label that stays open. */
  active: boolean;
  /** The selected station is playing: its label swaps white and red. */
  playing: boolean;
  health: HealthView;
  zIndex: number;
}

export interface StationMapMarkerHandle {
  setPosition: (latLng: GoogleLatLngLiteral) => void;
  setVisual: (visual: StationMarkerVisual) => void;
  destroy: () => void;
}

/**
 * A station on the map: a square centred on its place, on `overlayMouseTarget`.
 *
 * The marks are for the pointer only. The map is hidden from assistive technology and keyboard
 * users reach every station through the Stations list, so a mark takes no tab stop.
 */
export function createStationMapMarker(
  _google: GoogleMapsApi,
  map: GoogleMapInstance,
  latLng: GoogleLatLngLiteral,
  initial: StationMarkerVisual,
  handlers: {
    onClick: () => void;
    onMouseEnter: () => void;
    onMouseLeave: () => void;
  },
): StationMapMarkerHandle {
  const ctor = _google.maps.OverlayView as unknown as new () => GoogleOverlayMutable;
  const overlay = new ctor();

  let position = latLng;
  let root: HTMLDivElement | null = null;
  let line1El: HTMLSpanElement | null = null;
  let line2El: HTMLSpanElement | null = null;
  let visual = initial;

  const { onClick, onMouseEnter, onMouseLeave } = handlers;

  function syncDom() {
    if (!root || !line1El || !line2El) return;
    const { active, playing, health, zIndex, displayText, secondLine } = visual;
    root.className =
      "rk-mark" + (active ? " rk-mark--active" : "") + (active && playing ? " rk-mark--playing" : "");
    root.dataset.health = health;
    root.style.zIndex = String(zIndex);
    setLine(line1El, displayText);
    setLine(line2El, secondLine?.trim() ?? "");
  }

  /** The text, and what the ticker in index.css needs: a copy to follow it and its length to pace it. */
  function setLine(el: HTMLSpanElement, text: string) {
    el.textContent = text;
    el.dataset.text = text;
    el.style.setProperty("--chars", String(text.length));
  }

  function buildDom(pane: HTMLElement) {
    const el = document.createElement("div");
    const dot = document.createElement("span");
    dot.className = "rk-mark__dot";
    const label = document.createElement("span");
    label.className = "rk-mark__label";
    const line1 = document.createElement("span");
    line1.className = "rk-mark__line";
    const line2 = document.createElement("span");
    line2.className = "rk-mark__line";
    label.append(line1, line2);
    el.append(dot, label);

    el.addEventListener("click", onClick);
    el.addEventListener("mouseenter", onMouseEnter);
    el.addEventListener("mouseleave", onMouseLeave);

    pane.appendChild(el);
    root = el;
    line1El = line1;
    line2El = line2;
    syncDom();
  }

  overlay.onAdd = function (this: GoogleOverlayMutable) {
    const pane = this.getPanes?.()?.overlayMouseTarget;
    if (pane) buildDom(pane);
  };

  overlay.draw = function (this: GoogleOverlayMutable) {
    const projection = this.getProjection?.();
    if (!projection || !root) return;
    const pt = projection.fromLatLngToDivPixel?.(position);
    if (pt == null || pt.x == null || pt.y == null) return;
    root.style.left = `${pt.x}px`;
    root.style.top = `${pt.y}px`;
  };

  overlay.onRemove = function () {
    if (!root) return;
    root.removeEventListener("click", onClick);
    root.removeEventListener("mouseenter", onMouseEnter);
    root.removeEventListener("mouseleave", onMouseLeave);
    root.remove();
    root = null;
    line1El = null;
    line2El = null;
  };

  overlay.setMap(map);

  return {
    setPosition(latLngNext) {
      position = latLngNext;
      overlay.draw.call(overlay);
    },
    setVisual(next) {
      visual = next;
      syncDom();
    },
    destroy() {
      overlay.setMap(null);
    },
  };
}

type GoogleOverlayMutable = {
  onAdd: () => void;
  draw: () => void;
  onRemove: () => void;
  setMap: (map: GoogleMapInstance | null) => void;
  getPanes: () => {
    overlayMouseTarget?: HTMLElement;
  } | undefined;
  getProjection: () =>
    | {
        fromLatLngToDivPixel: (
          latLng: GoogleLatLngLiteral,
        ) => { x: number; y: number } | null | undefined;
      }
    | null
    | undefined;
};
