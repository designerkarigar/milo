import { apiClient, apiErrorMessage, responseBody } from "../Api/apiClient";

/**
 * Admin dashboard counts: GET /admin/metrics (backend ADMIN_METRICS_CONFIG). Display config below — `attention` is the
 * metric that needs action (highlighted when > 0), `link` the admin page. Sections the backend adds later still render
 * with their raw keys.
 */
export const METRIC_SECTIONS = [
  { key: "reports", label: "Reported users", link: "/dashboard/reports", attention: "open", metrics: { open: "Open", total: "All time" } },
  { key: "community", label: "Community posts", link: "/dashboard/community", attention: "pendingReview", metrics: { pendingReview: "To review", published: "Published" } },
  { key: "reels", label: "Video reels", link: "/dashboard/community", attention: "pendingReview", metrics: { pendingReview: "To review", published: "Published" } },
  { key: "places", label: "Places", link: "/dashboard/places-review", attention: "pendingReview", metrics: { pendingReview: "To review", published: "Published" } },
  { key: "users", label: "Users", link: "/dashboard/all-user", metrics: { total: "Total", new7d: "New · 7 days", new30d: "New · 30 days" } },
  { key: "pets", label: "Pets", metrics: { total: "Total", inMatching: "In matching", forAdoption: "For adoption" } },
  { key: "bookings", label: "Bookings", link: "/dashboard/all-bookings", metrics: { open: "Open", last30d: "Last 30 days" } },
  { key: "lostAndFound", label: "Lost & Found", link: "/dashboard/oversight", metrics: { lost: "Lost", found: "Found", reunited: "Reunited" } },
  { key: "adoption", label: "Adoption requests", link: "/dashboard/oversight", metrics: { pending: "Pending" } },
  { key: "claims", label: "Found-pet claims", link: "/dashboard/oversight", metrics: { pending: "Pending" } },
  { key: "vets", label: "Vets", link: "/dashboard/all-vets", attention: "unverified", metrics: { total: "Listed", unverified: "Unverified" } },
  { key: "creches", label: "Day cares", link: "/dashboard/all-creche", attention: "unverified", metrics: { total: "Listed", unverified: "Unverified" } },
  { key: "services", label: "Pet services", link: "/dashboard/all-serviceProviders", attention: "unverified", metrics: { total: "Listed", unverified: "Unverified" } },
  { key: "ngo", label: "NGOs", link: "/dashboard/all-ngo", attention: "unverified", metrics: { total: "Listed", unverified: "Unverified" } },
  { key: "market", label: "Pet shops", link: "/dashboard/all-shops", attention: "unverified", metrics: { total: "Listed", unverified: "Unverified" } },
  { key: "activists", label: "Activists", link: "/dashboard/all-activists", attention: "unverified", metrics: { total: "Listed", unverified: "Unverified" } },
];

/** Backend record → ordered cards: [{ key, label, link, attentionValue, items: [{ key, label, value }] }]. */
export const buildMetricCards = (record) => {
  const known = new Set(METRIC_SECTIONS.map((s) => s.key));
  const extra = Object.keys(record || {})
    .filter((k) => !known.has(k) && record[k] && typeof record[k] === "object")
    .map((k) => ({ key: k, label: k, metrics: Object.fromEntries(Object.keys(record[k]).map((m) => [m, m])) }));
  return [...METRIC_SECTIONS, ...extra]
    .filter((s) => record?.[s.key])
    .map((s) => ({
      key: s.key,
      label: s.label,
      link: s.link || null,
      attentionValue: s.attention ? record[s.key][s.attention] ?? null : null,
      items: Object.entries(s.metrics).map(([k, label]) => ({ key: k, label, value: record[s.key][k] ?? null })),
    }));
};

/** { cards, generatedAt } | { unavailable: message } (old backend / non-admin). */
export const fetchMetrics = async () => {
  try {
    const body = responseBody(await apiClient.get("/admin/metrics"));
    if (body?.status === "error") {
      if (/unsupported operation/i.test(String(body.message || ""))) return { unavailable: "Dashboard metrics need the latest backend deploy." };
      if (/not authorized/i.test(String(body.message || ""))) return { unavailable: "Metrics are available to admins only." };
      throw new Error(body.message || "We couldn't load metrics.");
    }
    return { cards: buildMetricCards(body?.record || {}), generatedAt: body?.record?.generatedAt || null };
  } catch (err) {
    throw new Error(apiErrorMessage(err, "We couldn't load metrics."));
  }
};
