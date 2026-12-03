// Pure helpers behind AdminDataTable: what a cell shows, and which rows pass the column filters.

/** The text a cell shows: the column's render({ value, data }) or the raw value. */
export const cellText = (column, row) => {
  const value = row?.[column.name];
  const shown = column.render ? column.render({ value, data: row }) : value;
  if (shown === null || shown === undefined) return "";
  if (typeof shown === "object") return ""; // renders return text; never filter on "[object Object]"
  return String(shown);
};

/**
 * One filter = { name, type: "string" | "number", operator: "contains" | "eq" | "gte" | "lte", value }.
 * Empty values don't filter. Text matching is case-insensitive and uses the shown text, so formatted
 * columns (location, dates, "Yes"/"No") filter the way they read.
 */
export const matchesFilter = (filter, column, row) => {
  const raw = filter?.value;
  if (raw === undefined || raw === null || String(raw).trim() === "") return true;
  if (!column) return true;
  const text = cellText(column, row);
  if (filter.type === "number") {
    const want = Number(raw);
    const have = Number(row?.[column.name] ?? text);
    if (!Number.isFinite(want)) return true;
    if (!Number.isFinite(have)) return false;
    if (filter.operator === "gte") return have >= want;
    if (filter.operator === "lte") return have <= want;
    return have === want;
  }
  const needle = String(raw).trim().toLowerCase();
  const hay = text.toLowerCase();
  return filter.operator === "eq" ? hay === needle : hay.includes(needle);
};

export const filterRows = (rows, columns, filters) => {
  const active = (filters || []).filter((f) => f && f.value !== undefined && f.value !== null && String(f.value).trim() !== "");
  if (!active.length) return rows;
  const byName = new Map(columns.map((c) => [c.name, c]));
  return rows.filter((row) => active.every((f) => matchesFilter(f, byName.get(f.name), row)));
};

/** Initial filter state from a filter definition list ({ name, type, operator, value? }). */
export const initialFilters = (definitions) => (definitions || []).map((f) => ({ ...f, value: f.value ?? "" }));
