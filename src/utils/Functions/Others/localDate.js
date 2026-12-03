/**
 * Local-calendar helpers for `<input type="date">` values ("YYYY-MM-DD").
 * Avoid `new Date("YYYY-MM-DD")` (parsed as UTC midnight) and `toISOString()` (UTC): both shift the calendar day
 * for users ahead of / behind UTC (e.g. before 05:30 IST "tomorrow" came out as today).
 */
const pad = (n) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for a Date, using the local calendar. */
export const toLocalDateInputValue = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Local midnight of an input value, or null when it isn't "YYYY-MM-DD". */
export const parseLocalDateInput = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
};

/** A new Date `days` calendar days after `date` (local). */
export const addLocalDays = (date, days) => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
};

/** Local midnight today. */
export const localToday = () => addLocalDays(new Date(), 0);

/** "DD/MM/YYYY" (the format the bookings API stores) for an input value; "" when invalid. */
export const formatInputAsDDMMYYYY = (value) => {
  const date = parseLocalDateInput(value);
  return date ? `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}` : "";
};
