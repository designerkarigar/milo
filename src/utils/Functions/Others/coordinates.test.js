import { parseCoordinates } from "./coordinates";

describe("parseCoordinates", () => {
  it("returns numbers for valid coordinates, including 0 and the range limits", () => {
    expect(parseCoordinates("18.52", "73.85")).toEqual({ lat: 18.52, long: 73.85 });
    expect(parseCoordinates(0, 0)).toEqual({ lat: 0, long: 0 });
    expect(parseCoordinates("-90", "180")).toEqual({ lat: -90, long: 180 });
  });

  it("rejects blank values instead of turning them into 0,0", () => {
    expect(parseCoordinates("", "73.85")).toBeNull();
    expect(parseCoordinates("18.52", "  ")).toBeNull();
    expect(parseCoordinates(undefined, null)).toBeNull();
  });

  it("rejects non-numbers and out-of-range values", () => {
    expect(parseCoordinates("north", "73")).toBeNull();
    expect(parseCoordinates("91", "73")).toBeNull();
    expect(parseCoordinates("18", "-181")).toBeNull();
  });
});
