import { describe, expect, it } from "vitest";
import {
  LINE_MAP_STYLE,
  MAP_BACKGROUND,
  getGoogleMapsScriptUrl,
  minZoomToAvoidHorizontalWorldRepeat,
} from "./googleMapStyle";

describe("google map style", () => {
  it("draws the map flat: no icons, no points of interest, a faint land on a black sea", () => {
    const find = (featureType: string | undefined, elementType: string) =>
      LINE_MAP_STYLE.find(
        (rule) => rule.featureType === featureType && rule.elementType === elementType,
      )?.stylers;

    expect(find(undefined, "labels.icon")).toEqual([{ visibility: "off" }]);
    expect(find("landscape", "geometry")).toEqual([{ color: "#180100" }]);
    expect(find("water", "geometry")).toEqual([{ color: MAP_BACKGROUND }]);
    expect(LINE_MAP_STYLE.find((rule) => rule.featureType === "poi")?.stylers).toEqual([
      { visibility: "off" },
    ]);
  });

  it("raises minimum zoom on wide viewports to avoid repeated world strips", () => {
    expect(minZoomToAvoidHorizontalWorldRepeat(400)).toBe(1);
    expect(minZoomToAvoidHorizontalWorldRepeat(900)).toBe(2);
    expect(minZoomToAvoidHorizontalWorldRepeat(5000)).toBe(5);
  });

  it("builds a scoped Google Maps script URL", () => {
    const url = new URL(getGoogleMapsScriptUrl("test-key"));

    expect(url.origin).toBe("https://maps.googleapis.com");
    expect(url.searchParams.get("key")).toBe("test-key");
    expect(url.searchParams.get("callback")).toBe("initRadioKlassikMaps");
  });
});
