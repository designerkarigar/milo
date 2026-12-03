// Sign-in redirects for pages that need a signed-in member.
// A guest is sent to `/home?signin=1&next=<path>`: the navbar opens the login popup, and after any successful
// sign-in (email, Google, Facebook, phone) it sends the member back to `next`.

export const SIGNIN_PARAM = "signin";
export const NEXT_PARAM = "next";

/** Only same-site paths are followed after sign-in ("/x", never "//host" or "https://…"). */
export const safeNextPath = (value) => {
  const next = String(value || "");
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
};

/** URL that asks the visitor to sign in and then return to `nextPath`. */
export const signInUrl = (nextPath, base = "/home") => {
  const params = new URLSearchParams({ [SIGNIN_PARAM]: "1" });
  const next = safeNextPath(nextPath);
  if (next) params.set(NEXT_PARAM, next);
  return `${base}?${params.toString()}`;
};

/** Friendly name for the page a guest was going to, for the login popup's notice. */
export const describeNextPath = (nextPath) => {
  const path = (safeNextPath(nextPath) || "").split("?")[0];
  const names = [
    [/^\/lost-found\/[^/]+\/sighting/, "report a sighting"],
    [/^\/lost-found\/report/, "report a lost or found pet"],
    [/^\/lost-found\/match-requests/, "your claim requests"],
    [/^\/lost-found\/[^/]+/, "this Lost & Found report"],
    [/^\/lost-found/, "Lost & Found"],
    [/^\/adopt/, "adoption"],
    [/^\/my-pets|^\/add-pet/, "your pets"],
    [/^\/my-bookings/, "your bookings"],
    [/^\/profile/, "your profile"],
    [/^\/notifications/, "your notifications"],
    [/^\/match-making/, "pet matching"],
    [/^\/community/, "the community"],
    [/^\/places/, "pet-friendly places"],
    [/^\/pet-services/, "pet services"],
    [/^\/marketplace/, "the marketplace"],
    [/^\/search/, "search"],
  ];
  const hit = names.find(([rx]) => rx.test(path));
  return hit ? hit[1] : "this page";
};
