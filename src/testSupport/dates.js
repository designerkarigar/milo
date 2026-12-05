// Local-calendar date helpers for booking / scheduling tests, so they never depend on today's date.

const pad = (n) => String(n).padStart(2, "0");

/** `YYYY-MM-DD` as a date <input> holds it (local calendar). */
export const dateInput = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** `DD/MM/YYYY`, the format the booking APIs take. */
export const ddmmyyyy = (date) => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;

/**
 * The first `weekday` (0 = Sunday … 6 = Saturday) at least `minDaysAhead` days from today (local midnight).
 * With `past: true`, searches backwards instead: the latest such weekday at least |minDaysAhead| days ago.
 */
export const nextWeekday = (weekday, minDaysAhead = 1, past = false) => {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + minDaysAhead);
  const step = past ? -1 : 1;
  while (d.getDay() !== weekday) d.setDate(d.getDate() + step);
  return d;
};
