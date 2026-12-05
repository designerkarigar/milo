import { chrecheColumn, formatAvailableHoursForCell, formatDaysOfOperationForCell, formatLocationForCell, formatVerifiedForCell, placesColumn, usersColumn, vetColumn } from "./Column";
import { allBookingFilter, bookingFilter, placesFilter, placesPendingFilter } from "./Filters";

const render = (columns, name, value, data = {}) => columns.find((c) => c.name === name).render({ value, data });

describe("cell formatters", () => {
  it("verified: only a true flag (or 'true' string) is Yes", () => {
    expect([true, "true", false, "false", undefined, 1].map(formatVerifiedForCell)).toEqual(["Yes", "Yes", "No", "No", "No", "No"]);
  });

  it("location: strings as-is, objects joined without blanks", () => {
    expect(formatLocationForCell(null)).toBe("");
    expect(formatLocationForCell("Pune")).toBe("Pune");
    expect(formatLocationForCell({ address: "1 MG Rd", city: "Pune", state: " ", zip: 411001, country: null })).toBe("1 MG Rd, Pune, 411001");
    expect(formatLocationForCell(42)).toBe("42");
  });

  it("available hours: string, {from,to}, or a list of those", () => {
    expect(formatAvailableHoursForCell(undefined)).toBe("");
    expect(formatAvailableHoursForCell("24x7")).toBe("24x7");
    expect(formatAvailableHoursForCell({ from: "09:00", to: "17:00" })).toBe("09:00 - 17:00");
    expect(formatAvailableHoursForCell([{ from: "09:00", to: "13:00" }, "evening", null, { from: "x" }, 5])).toBe("09:00 - 13:00, evening");
    expect(formatAvailableHoursForCell({ from: "09:00" })).toBe("[object Object]");
    expect(formatAvailableHoursForCell(8)).toBe("8");
  });

  it("days of operation: strings, primitives, {day}/{name} objects", () => {
    expect(formatDaysOfOperationForCell(null)).toBe("");
    expect(formatDaysOfOperationForCell("Mon-Fri")).toBe("Mon-Fri");
    expect(formatDaysOfOperationForCell({ day: "Mon" })).toBe("Mon");
    expect(formatDaysOfOperationForCell({ name: "Tue" })).toBe("Tue");
    expect(formatDaysOfOperationForCell({})).toBe("[object Object]");
    expect(formatDaysOfOperationForCell(3)).toBe("3");
    expect(formatDaysOfOperationForCell(["Mon", 2, true, { day: "Wed" }, { name: "Thu" }, {}, null])).toBe("Mon, 2, true, Wed, Thu");
  });
});

describe("column renderers", () => {
  it("creche name falls back to crecheName", () => {
    expect(render(chrecheColumn, "name", "Happy Tails")).toBe("Happy Tails");
    expect(render(chrecheColumn, "name", " ", { crecheName: "Paws Inn" })).toBe("Paws Inn");
    expect(render(chrecheColumn, "name", null, {})).toBe("");
  });

  it("dates, flags, locations and timings render through the shared formatters", () => {
    expect(render(usersColumn, "crdt", undefined)).toBe("N/A");
    expect(render(usersColumn, "crdt", 1700000000000)).toBe(new Date(1700000000000).toLocaleString());
    expect(render(placesColumn, "verified", true)).toBe("Yes");
    expect(render(placesColumn, "location", { city: "Goa" })).toBe("Goa");
    expect(render(vetColumn, "availableHours", { from: "9", to: "5" })).toBe("9 - 5");
    expect(render(vetColumn, "daysOfOperation", ["Sat", "Sun"])).toBe("Sat, Sun");
  });
});

describe("filters", () => {
  it("all-bookings filters add the service type to the booking filters", () => {
    expect(allBookingFilter.map((f) => f.name)).toEqual(["serviceType", ...bookingFilter.map((f) => f.name)]);
    expect(bookingFilter.find((f) => f.name === "amount")).toEqual({ name: "amount", type: "number", operator: "gte" });
  });

  it("the places review queue pre-sets status = PENDING_REVIEW without changing the base filters", () => {
    const pending = placesPendingFilter();
    expect(pending.find((f) => f.name === "status")).toEqual({ name: "status", type: "string", operator: "eq", value: "PENDING_REVIEW" });
    expect(placesFilter.find((f) => f.name === "status").operator).toBe("contains");
    expect(pending).toHaveLength(placesFilter.length);
  });
});
