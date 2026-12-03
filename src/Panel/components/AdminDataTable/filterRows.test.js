import { cellText, filterRows, initialFilters, matchesFilter } from "./filterRows";

const columns = [
  { name: "name", header: "Name" },
  { name: "location", header: "Location", render: ({ value }) => (value ? `${value.city}, ${value.state}` : "") },
  { name: "verified", header: "Verified", render: ({ value }) => (value ? "Yes" : "No") },
  { name: "amount", header: "Amount" },
  { name: "status", header: "Status" },
];
const rows = [
  { uid: "1", name: "Happy Paws", location: { city: "Noida", state: "UP" }, verified: true, amount: 500, status: "PENDING_REVIEW" },
  { uid: "2", name: "Vet Care", location: { city: "Delhi", state: "DL" }, verified: false, amount: 0, status: "PUBLISHED" },
  { uid: "3", name: "Paw Clinic", location: null, verified: false, amount: "1200", status: "PENDING_REVIEW_X" },
];

describe("AdminDataTable filters", () => {
  it("cellText uses the column render (never [object Object])", () => {
    expect(cellText(columns[1], rows[0])).toBe("Noida, UP");
    expect(cellText({ name: "location" }, rows[0])).toBe("");
    expect(cellText(columns[0], {})).toBe("");
  });

  it("text filters are case-insensitive contains on the shown text", () => {
    const f = (name, value, extra = {}) => ({ name, type: "string", operator: "contains", value, ...extra });
    expect(filterRows(rows, columns, [f("name", "paw")]).map((r) => r.uid)).toEqual(["1", "3"]);
    expect(filterRows(rows, columns, [f("location", "noida")]).map((r) => r.uid)).toEqual(["1"]);
    expect(filterRows(rows, columns, [f("verified", "no")]).map((r) => r.uid)).toEqual(["2", "3"]);
    expect(filterRows(rows, columns, [f("name", "paw"), f("verified", "yes")]).map((r) => r.uid)).toEqual(["1"]);
  });

  it("eq matches the whole value; empty filters don't filter", () => {
    expect(filterRows(rows, columns, [{ name: "status", type: "string", operator: "eq", value: "PENDING_REVIEW" }]).map((r) => r.uid)).toEqual(["1"]);
    expect(filterRows(rows, columns, [{ name: "status", operator: "eq", value: "  " }])).toBe(rows);
  });

  it("number filters compare numerically", () => {
    const gte = (value) => ({ name: "amount", type: "number", operator: "gte", value });
    expect(filterRows(rows, columns, [gte("500")]).map((r) => r.uid)).toEqual(["1", "3"]);
    expect(matchesFilter(gte("abc"), columns[3], rows[0])).toBe(true);
    expect(matchesFilter({ name: "amount", type: "number", operator: "lte", value: "0" }, columns[3], rows[1])).toBe(true);
  });

  it("a filter for an unknown column is ignored; initialFilters fills empty values", () => {
    expect(filterRows(rows, columns, [{ name: "nope", operator: "contains", value: "x" }])).toHaveLength(3);
    expect(initialFilters([{ name: "a" }, { name: "b", value: "x" }])).toEqual([{ name: "a", value: "" }, { name: "b", value: "x" }]);
  });
});
