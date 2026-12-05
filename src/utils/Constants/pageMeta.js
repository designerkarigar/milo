// Per-route page titles and descriptions, applied on every navigation by components/RouteMeta.
// Pages with content-specific meta (home, a blog post, …) still render <SEO /> to override these.
// Order matters: the first matching pattern wins (react-router matchPath).

const SITE = "Milo";
const DEFAULT_DESCRIPTION =
  "Milo is India's pet care platform: find trusted vets, day care, groomers, walkers and trainers, pet-friendly places, NGOs and rescue activists, and help lost pets get home.";

export const withSite = (title) => (title ? `${title} | ${SITE}` : `${SITE} - Pet Care Platform`);

export const PAGE_META = [
  { path: "/", title: null },
  { path: "/home", title: null },
  { path: "/blogs", title: "Pet Care Blog", description: "Guides and stories on caring for dogs, cats, birds, fish and farm animals, from the Milo community." },
  { path: "/blogview", title: "Blog" },
  { path: "/events", title: "Pet Events", description: "Adoption drives, vaccination camps and pet meet-ups near you." },
  { path: "/vets", title: "Find a Vet", description: "Find trusted veterinarians and animal hospitals near you and book a visit." },
  { path: "/daycare", title: "Pet Day Care & Boarding", description: "Find safe pet day care, creches and boarding near you." },
  { path: "/places", title: "Pet-friendly Places", description: "Cafés, parks, stays and shops that welcome pets." },
  { path: "/pet-services", title: "Groomers, Walkers & Trainers", description: "Book trusted groomers, dog walkers and trainers." },
  { path: "/ngos", title: "Animal Welfare NGOs", description: "Rescue, adoption and care organisations you can support." },
  { path: "/activists", title: "Rescue Activists", description: "Verified volunteers who rescue and care for animals near you." },
  { path: "/adopt", title: "Adopt a Pet", description: "Pets looking for a new home — request to adopt on Milo." },
  { path: "/adoption-requests", title: "Adoption Requests" },
  { path: "/marketplace", title: "Pet Shops & Products", description: "Pet shops near you and the products they carry." },
  { path: "/search", title: "Search" },
  { path: "/match-making/requests", title: "Match Requests" },
  { path: "/match-making", title: "Pet Matching" },
  { path: "/notifications/open", title: "Opening notification" },
  { path: "/notifications", title: "Notifications" },
  { path: "/profile", title: "My Profile" },
  { path: "/favourites", title: "My Favourites" },
  { path: "/list-your-business", title: "List Your Business" },
  { path: "/my-listings/catalog/:marketId", title: "Shop Catalog" },
  { path: "/my-listings", title: "My Listings" },
  { path: "/provider-bookings", title: "Booking Requests" },
  { path: "/community", title: "Community" },
  { path: "/my-pets", title: "My Pets" },
  { path: "/my-bookings", title: "My Bookings" },
  { path: "/pet-insurance/:petId", title: "Pet Registration & Insurance" },
  { path: "/pet-insurance", title: "Registration & Insurance" },
  { path: "/pet/:petId", title: "Pet Profile" },
  { path: "/add-pet/*", title: "Add a Pet" },
  { path: "/lost-found/report", title: "Report a Lost or Found Pet" },
  { path: "/lost-found/match-requests", title: "Claim Requests" },
  { path: "/lost-found/match-room/:roomId", title: "Match Room" },
  { path: "/lost-found/:reportId/sighting", title: "Report a Sighting" },
  { path: "/lost-found/:uid/sightings/:sightingUid", title: "Sighting" },
  { path: "/lost-found/:uid", title: "Lost & Found Report" },
  { path: "/lost-found", title: "Lost & Found", description: "Lost and found pets near you — report, search and share sightings." },
  { path: "/booking-checkout", title: "Book Day Care" },
  { path: "/vet-booking-checkout", title: "Book a Vet" },
  // Legal pages: canonical URLs are /privacy-policy and /terms-and-conditions (cd7451a); the old paths stay routed.
  { path: "/privacy-policy", title: "Privacy Policy" },
  { path: "/privacy_policy", title: "Privacy Policy" },
  { path: "/terms-and-conditions", title: "Terms & Conditions" },
  { path: "/terms", title: "Terms & Conditions" },
  { path: "/delete-account", title: "Delete Your Account" },
  { path: "/no_internet", title: "You're offline" },
  { path: "/login", title: "Admin Login" },
  // Admin panel (also used as the page's visually-hidden <h1>)
  { path: "/dashboard", title: "Admin · Overview" },
  { path: "/dashboard/portal_blogs", title: "Admin · Blogs" },
  { path: "/dashboard/BlogView", title: "Admin · Edit blog" },
  { path: "/dashboard/portal_events", title: "Admin · Events" },
  { path: "/dashboard/EventsView", title: "Admin · Edit event" },
  { path: "/dashboard/all-vets", title: "Admin · Vets" },
  { path: "/dashboard/all-creche", title: "Admin · Creches" },
  { path: "/dashboard/all-serviceProviders", title: "Admin · Service providers" },
  { path: "/dashboard/all-ngo", title: "Admin · NGOs" },
  { path: "/dashboard/all-places", title: "Admin · Places" },
  { path: "/dashboard/places-review", title: "Admin · Places to review" },
  { path: "/dashboard/all-activists", title: "Admin · Activists" },
  { path: "/dashboard/all-shops", title: "Admin · Pet shops" },
  { path: "/dashboard/all-user", title: "Admin · Users" },
  { path: "/dashboard/manage_user", title: "Admin · Manage user" },
  { path: "/dashboard/DetailPage", title: "Admin · Listing details" },
  { path: "/dashboard/BookingTable", title: "Admin · Bookings by type" },
  { path: "/dashboard/all-bookings", title: "Admin · All bookings" },
  { path: "/dashboard/bookingDetail", title: "Admin · Booking details" },
  { path: "/dashboard/community", title: "Admin · Community posts" },
  { path: "/dashboard/reports", title: "Admin · Reported users" },
  { path: "/dashboard/oversight", title: "Admin · Oversight" },
  { path: "/dashboard/broadcast", title: "Admin · Send notification" },
  { path: "/dashboard/support-view", title: "Admin · Support view" },
  { path: "/dashboard/activity", title: "Admin · Activity log" },
  { path: "/dashboard/pet-services/queue", title: "Admin · Pet services queue" },
  { path: "/dashboard/pet-services/registration", title: "Admin · Registration" },
  { path: "/dashboard/pet-services/application", title: "Admin · Insurance application" },
  { path: "/dashboard/pet-services/appointments", title: "Admin · Appointments desk" },
  { path: "/dashboard/pet-services/settings", title: "Admin · Pet services setup" },
  { path: "/dashboard/*", title: "Admin" },
];

/** The PAGE_META entry for a pathname (first match), or undefined. */
export const findPageMeta = (pathname, matchPath) => PAGE_META.find((m) => matchPath({ path: m.path, end: true }, pathname));

export { DEFAULT_DESCRIPTION };
