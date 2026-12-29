import type { GoogleMapTypeStyle } from "./googleMapsTypes";

const rawMapId = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string | undefined;

/** Standard Web Mercator tile edge length in CSS pixels at zoom 0 for one tile. */
const TILE_SIZE_PX = 256;
/** Slightly over the viewport so we do not sit exactly on the repeat threshold. */
const WORLD_WIDTH_MARGIN = 1.12;

export const googleMapsConfig = {
  apiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined,
  /**
   * Not passed to `Map` while using classic `google.maps.Marker` default pins —
   * a Cloud `mapId` forces WebGL vector basemap where optimized legacy markers often disappear.
   * For custom vector styles + pins, migrate to `AdvancedMarkerElement` and pass `mapId` again.
   */
  mapId: rawMapId?.trim() ? rawMapId.trim() : undefined,
  defaultCenter: { lat: 50, lng: 10 },
  /** Google zoom: larger = closer. On a phone-wide map, 3.4 shows Europe from Lisbon to Kyiv. */
  defaultZoom: 3.4,
  /**
   * Soft floor: `map.minZoom` is never set below this, but it may be raised on wide
   * screens so the world does not tile horizontally into tiny repeated maps.
   */
  minZoomFloor: 2,
  /** Highest zoom allowed (closest in). Street detail is typically ~18–22. */
  maxZoom: 20,
};

/**
 * Smallest integer zoom at which one world circumference (~`256 * 2^z` CSS px) is at least
 * as wide as the map container, so the default roadmap does not show multiple world strips.
 */
export function minZoomToAvoidHorizontalWorldRepeat(widthCssPx: number): number {
  const w = Math.max(1, widthCssPx);
  const needPx = w * WORLD_WIDTH_MARGIN;
  let z = 1;
  while (z < 24 && TILE_SIZE_PX * 2 ** z < needPx) {
    z += 1;
  }
  return z;
}

export function getGoogleMapsScriptUrl(apiKey: string): string {
  const params = new URLSearchParams({
    key: apiKey,
    callback: "initRadioKlassikMaps",
    v: "weekly",
  });
  return `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
}

/** Mixes of --text (red) into --bg (black), as in index.css: 10 % is --fill, 45 % is --line. */
const SEA = "#000000";
const LAND = "#180100"; // 10 %
const FAINT = "#3c0200"; // 25 %: roads, province lines
const LINE = "#6c0401"; // 45 %: country borders
const NAME = "#900601"; // 60 %: place names. 2.1:1 on the land, kept under the stations on purpose

export const MAP_BACKGROUND = SEA;

/**
 * A faint drawing under the stations: black sea, land one step off black, dark red lines and names.
 * Only the station squares are full red. Google cannot stroke a coastline, so the land tint draws it.
 * No icons, no points of interest, no relief. JSON styles only work on a raster map.
 */
export const LINE_MAP_STYLE: GoogleMapTypeStyle[] = [
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: NAME }] },
  // No halo: a name is plain on the land, as on a drawn map.
  { elementType: "labels.text.stroke", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: LAND }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: FAINT }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road.local", stylers: [{ visibility: "simplified" }] },
  {
    featureType: "administrative",
    elementType: "geometry.stroke",
    stylers: [{ color: LINE }, { weight: 0.6 }],
  },
  {
    featureType: "administrative.province",
    elementType: "geometry.stroke",
    stylers: [{ color: FAINT }],
  },
  { featureType: "administrative.province", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: SEA }] },
  { featureType: "water", elementType: "labels", stylers: [{ visibility: "off" }] },
];
