/**
 * Form latitude / longitude → numbers, or null when either is blank, not a number or out of range.
 * (`Number("")` is 0, so a blank field must never reach Number() unchecked — it would place the point at 0,0.)
 */
export const parseCoordinates = (lat, long) => {
  if (String(lat ?? "").trim() === "" || String(long ?? "").trim() === "") return null;
  const latNum = Number(lat);
  const longNum = Number(long);
  if (!(latNum >= -90 && latNum <= 90) || !(longNum >= -180 && longNum <= 180)) return null;
  return { lat: latNum, long: longNum };
};
