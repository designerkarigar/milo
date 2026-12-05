# FEATURES — milo-web (currently supported)

Inventory of what the web app does today, from a full code read on 2026-11-28.
Status key: ✅ Working · ⚠️ Partial / has known defect · 🚧 Stub / placeholder · ❌ Broken

> **Phase 0 update (2026-11-29):** these rows' defects are fixed and they are now ✅ (pending a signed-in/admin live test):
> 3.2, 3.3 (no hard-coded location) · 4.2 (free vets bookable) · 5.1 (browse shows all reports, "Page 1") ·
> 5.3, 5.7, 5.9 (fetch by id / my reports) · 5.5 (local seen-at time) · 6.3, 6.4 (all vets/creches) ·
> 6.9–6.12 (no photo auto-approve) · 6.10/6.16 (`creches` booking type) · 6.14 (disable / enable / global sign-out) · 6.19 (events token).
> The table rows below still describe the pre-fix state for traceability.

Columns: **Route** · **Access** (Public / Login / Admin) · **Backend APIs** (relative to `BaseUrl` = `/v1`).

---

## 1. Public website

| # | Feature | Route | Access | Backend APIs | Status | Notes |
|---|---------|-------|--------|--------------|--------|-------|
| 1.1 | Home page | `/`, `/home` | Public | `GET /web/blogs` | ✅ | Hero video (CloudFront, local fallback), features, testimonial, latest 4 blogs, SEO JSON-LD, floating heart balloons. |
| 1.2 | Vet directory | `/vets` | Public | `GET /web/vets?pageNo&pageSize&lat&long&city&search` | ✅ | Geo-sorted by browser location (cached 24h), falls back to no-location; city autocomplete (Indian cities list); free-text search; 20/page. |
| 1.3 | Vet detail modal | `/vets` (modal) | Public | — (list data) | ✅ | Fee, specialization, experience, license, languages, services, days/hours, photos (ID-proof hidden). |
| 1.4 | Daycare (creche) directory | `/daycare` | Public | `GET /web/creches?...` (same params as vets) | ✅ | Same search/geo/pagination behaviour as vets. |
| 1.5 | Creche detail modal | `/daycare` (modal) | Public | — | ✅ | Pricing/hr, capacity, days/hours, features (separate dog area, live camera, diet support). |
| 1.6 | Blog list | `/blogs` | Public | `GET /web/blogs?pageSize=999999` + S3/CloudFront HTML | ⚠️ | Thumbnails derived by downloading every blog's HTML (slow at scale). No pagination. |
| 1.7 | Blog reader | `/blogview?id=` | Public | `GET /blogs/{id}` (if logged in) → fallback `GET /web/blogs/{id}`; HTML from S3 | ✅ | Inline base64 content or S3 HTML; embedded S3 images re-signed. |
| 1.8 | Events list | `/events` | Public | `GET /web/events?pageNo&pageSize=5` | ✅ | Card list + details modal (place, time, price, contact). |
| 1.9 | Marketplace | `/marketplace` | Login | `GET /market?uid`, `/userOperations/searchMarketCatalog`, `searchMarketByItems` | ✅ | Shops + catalog modal + reviews; product search; shops that carry X. Owners manage catalog at `/my-listings/catalog/:marketId`. |
| 1.10 | Privacy policy | `/privacy-policy` (old `/privacy_policy` still routed) | Public | — | ✅ | Version 2.0, Milo Social Private Limited (cd7451a, 2026-11-30). |
| 1.11 | Terms & conditions | `/terms-and-conditions` (old `/terms` still routed) | Public | — | ✅ | Version 1.1, 22 sections (cd7451a); replaced the draft from TEST_PLAN #28. |
| 1.12 | Delete account | `/delete-account` | Public | — | ✅ | Email-based request page for Facebook Login / store reviewers; signed-in users also get a link to instant in-app deletion on `/profile`. |
| 1.12 | SEO | all public pages | Public | — | ✅ | `SEO` component sets title/meta/OG/Twitter/canonical/JSON-LD; `robots.txt` + Google site verification. |
| 1.13 | No-internet page | `/no_internet` | Public | polls `dns.google.com` | ✅ | Auto-returns to `/home` when online. |
| 1.14 | 404 page | `*` | Public | — | ✅ | Illustration only. |

## 2. User account (public site)

| # | Feature | Route | Access | Backend APIs | Status | Notes |
|---|---------|-------|--------|--------------|--------|-------|
| 2.1 | Login / Sign-up modal | Navbar, any gated action | Public | Firebase Auth; `GET /loggedInUser`; `POST /user` (Guest → registered) | ✅ | Google, Facebook, phone OTP (+1/+91/+44/+61/+86), email+password, forgot password. reCAPTCHA Enterprise token fetched (not enforced). |
| 2.2 | Profile view | Navbar → My Profile | Login | `GET /loggedInUser` | ✅ | Read-only modal: photo, name, about, email, mobile, location, verified. No profile editing. |
| 2.3 | Logout | Navbar | Login | Firebase + Cognito sign-out | ✅ | Clears local session keys. |
| 2.4 | Browser push notifications | auto after login | Login | `PUT /userOperations/updateDeviceDetails`; FCM; `POST /notifications/unregisterDevice` on logout | ✅ | Requires `REACT_APP_FIREBASE_VAPID_KEY`. Background: shown by the SW (no duplicates), click → `/notifications/open` → deep link. Foreground: clickable toast + badge refresh. |
| 2.5 | Notification centre | navbar bell, `/notifications` | Login | `POST /notifications/inbox\|unreadCount\|markRead\|markAllRead\|delete` | ✅ | Unread badge (refresh on sign-in, tab focus, 2-min poll, live push); inbox with category tabs, unread-only, load more, mark read on open, mark all read, delete. |
| 2.5 | Floating quick actions (+) | all non-admin pages | Login (prompts) | — | ⚠️ | "Add your pet", "Lost n found" work; "Post about your pet" is a placeholder alert. |

## 3. Pets

| # | Feature | Route | Access | Backend APIs | Status | Notes |
|---|---------|-------|--------|--------------|--------|-------|
| 3.1 | My Pets | `/my-pets` | Login | `GET /pets?useQueryFilter=false`, `GET /pets/{id}` | ✅ | Carousel with swipe; shows breed, location, adoption flag, matching flag. |
| 3.2 | Add pet — photo + name | `/add-pet/capture` | Login | Firebase Storage upload; `POST /pets` | ⚠️ | Camera/gallery; 10-pet limit enforced client-side. **Pet location hard-coded to a fixed Noida address.** |
| 3.3 | Add pet — AI profile | `/add-pet/profile?draft=` | Login | `PUT /aiOperations/petDetection`; `PUT /pets/{uid}` | ⚠️ | AI detects type/breed/origin/mass/lifespan/description in background; user edits & saves. Draft lives in memory (lost on refresh). Same hard-coded location. |
| 3.4 | Pet profile view/edit | `/pet/:petId` | Login | `GET /pets/{id}`, `PUT /pets/{id}` | ✅ | Inline edit of name/details/about/adoption flag. Read-only mode when opened from match-making. |
| 3.5 | Match-making | `/match-making` | Login | `GET /match/find?uid&pageNo&pageSize`, `POST /match/sendRequest`, `PUT /match/noMatch` | ✅ | "Matching as" pet selector, infinite load, opens pet profile; ♥ sends a request, ✕ marks not interested. No filter UI yet. |
| 3.5a | Match requests | `/match-making/requests` | Login | `GET /match/received`, `/match/sent`, `PUT /match/acceptRequest\|rejectRequest\|cancelRequest\|block` | ✅ | Tabs Received / Sent / Matches; accept/decline, withdraw, block. |

## 4. Bookings (user side)

| # | Feature | Route | Access | Backend APIs | Status | Notes |
|---|---------|-------|--------|--------------|--------|-------|
| 4.1 | Book a creche | `/booking-checkout` | Login | `POST /bookings/creches` | ✅ | Date range limited to creche operating days; amount = rate × 8h × operating days. From and to must differ (no single-day booking). No payment. |
| 4.2 | Book a vet | `/vet-booking-checkout` | Login | `POST /bookings/vets` | ⚠️ | Future date on operating days; 1-hour slots from available hours. **Disabled when consultation fee is 0.** No payment. |
| 4.3 | My Bookings | `/my-bookings` | Login | `GET /bookings?useQueryFilter=false` | ✅ | Paginated cards with status, dates, amount. No cancel/reschedule. |
| 4.4 | Registration & insurance: my pets | `/pet-insurance` | Login | `GET /pets`, `/petServices/getPetInsuranceJourney` | ✅ | Every pet with its registration + insurance stage and next step (avatar menu). Added 2026-12-04. |
| 4.5 | Pet journey: registration appointment | `/pet-insurance/:petId?step=book` | Login | `/petServices/listAppointmentTypes`, `searchAppointmentCenters`, `getAppointmentRequirements`, `getAppointmentAvailability`, `bookAppointment`, `rescheduleAppointment`, `updateAppointmentStatus` (CANCELED), `listAppointments` | ✅ | Center near me / by city, fee + cancellation rule, slot picker, documents first when the type needs them; reschedule / cancel until the cutoff. |
| 4.6 | Pet journey: registration certificate | `/pet-insurance/:petId?step=certificate` | Login | `listDocumentRequirements`, `submitPetRegistration`, `resubmitPetRegistration`, `getPetRegistration`, `getDocumentUrl` | ✅ | Self-obtained or from the attended appointment; fix + resubmit a rejected one (reason shown); renewal when expired. Files upload straight to the private bucket (`pet-docs/<uid>/`). |
| 4.7 | Pet journey: insurance application | `/pet-insurance/:petId?step=insurance` | Login | `createInsuranceDraft`, `updateInsuranceDraft`, `getInsuranceApplication`, `submitInsuranceApplication`, `acceptInsuranceQuote`, `withdrawInsuranceApplication` | ✅ | Document checklist (registration certificate attached automatically), cover preferences, consent (text per backend CONSENT_VERSION — **wording pending product/legal review**), submit only when the server says ready; quotes → accept; withdraw until paid. Premium is collected offline by the agent. |
| 4.8 | Pet journey: policy | `/pet-insurance/:petId?step=policy` | Login | `getInsurancePolicy`, `getDocumentUrl` (INSURANCE_POLICY) | ✅ | Policy details + documents through 5-minute signed links. Notifications for registrations / applications / policies open the matching step. |

## 5. Lost & Found

| # | Feature | Route | Access | Backend APIs | Status | Notes |
|---|---------|-------|--------|--------------|--------|-------|
| 5.1 | Browse & search reports | `/lost-found` | Login | `GET /lostAndFound?pageNo&pageSize&status&petType&breed&color&gender&country&state&city&radius&lat&long` | ⚠️ | Free-text + advanced filters, radius search (needs GPS), distance chips, "Reunited pets" section. Pager shows "Page 0" on first page. |
| 5.2 | Report lost / found pet (wizard) | `/lost-found/report?mode=lost\|found` | Login | Firebase upload; `PUT /aiOperations/petDetection` (found only); `POST /lostAndFound` | ✅ | 4 steps: photo → optional location (GPS + reverse geocode via OSM/BigDataCloud) → details (AI pre-fill for found pets) → contact. Photo sent as base64 (Firebase upload result unused). |
| 5.3 | Report details | `/lost-found/:uid` | Login | `GET /lostAndFound` (list scan) | ⚠️ | Full info, reunion story, owner/status strip. **Only finds reports on the first list page.** |
| 5.4 | Contact reporter | details / cards | Login | — | ✅ | Shows only phone/email the reporter allowed; copy to clipboard. |
| 5.5 | Report a sighting | `/lost-found/:reportId/sighting` | Login | Firebase upload; `POST /reports/{id}/sightings` | ⚠️ | Time, confidence, GPS, landmark, notes, optional photo, opt-in phone/email sharing. Blocked for reunited reports. **Default "seen at" is UTC shown as local time.** |
| 5.6 | Live sightings panel | details → "N Sightings" | Login | `GET /reports/{id}/sightings` | ✅ | Slide-in panel: timeline, map link, witness contact (opt-in only), open detail in new tab. |
| 5.7 | Sighting detail | `/lost-found/:uid/sightings/:sightingUid` | Login | list scan + `GET /reports/{id}/sightings` | ⚠️ | Same first-page limitation as 5.3. |
| 5.8 | Mark as reunited | details (owner only) | Login (owner) | Firebase upload; `PATCH /lostAndFound/{uid}/reunited` | ✅ | Optional reunion message + photo. Ownership inferred client-side by matching identifiers. |
| 5.9 | "This might be my pet" claim | details of a FOUND report | Login | `POST /claim-requests` | ⚠️ | Message (≥20 chars) + optional link to own lost report. Own-lost-report dropdown limited to first list page. |
| 5.10 | Claim requests inbox (finder) | `/lost-found/match-requests` | Login | `GET /claim-requests/received`, `PATCH /claim-requests/{id}` | ✅ | Accept / reject with confirm. |
| 5.11 | Match chat | `/lost-found/match-room/:roomId` | Login | — | 🚧 | Placeholder; no real chat. |

## 6. Admin panel (`/login`, `/dashboard/*`)

Access: Cognito login. Since 2026-12-02 the `/dashboard` shell checks the role from `GET /loggedInUser` (token `custom:role`): admins get the full menu, agents only "Pet services" (work queue + appointments desk), everyone else a notice. Backend still enforces every action.

| # | Feature | Route | Backend APIs | Status | Notes |
|---|---------|-------|--------------|--------|-------|
| 6.1 | Admin login / logout | `/login` | `POST /auth/signIn`, `GET /loggedInUser` | ✅ | Session flag auto-expires after 30 min (only while the tab stays open). |
| 6.2 | Dashboard home | `/dashboard` | — | 🚧 | Welcome text only; no metrics. |
| 6.3 | Vets table | `/dashboard/all-vets` | `GET /web/vets` | ⚠️ | **Shows only first 20, public endpoint.** Grid filters, local pagination. |
| 6.4 | Creches table | `/dashboard/all-creche` | `GET /web/creches` | ⚠️ | Same 20-row limitation. |
| 6.5 | Service providers table | `/dashboard/all-serviceProviders` | `GET /services?pageSize=9999` | ✅ | |
| 6.6 | NGO table | `/dashboard/all-ngo` | `GET /ngo?pageSize=9999` | ✅ | |
| 6.7 | Places table | `/dashboard/all-places` | `GET /managePlaces/list` | ✅ | All statuses (draft/pending/published/closed). |
| 6.8 | Users table | `/dashboard/all-user` | `GET /user?pageSize=9999` | ✅ | Derived type (Vet/Creche/NGO/Activist/User). |
| 6.9 | Vet detail + edit + verify | `/dashboard/DetailPage?type=vets` | `GET /web/vets/{id}`, `PUT /vets/{uid}`, `PUT /admin/verify/vets` | ⚠️ | Edit profile/professional/location, accept/reject photos. **Save auto-approves undecided photos.** |
| 6.10 | Creche detail + edit + verify | `...type=creches` | `GET /web/creches/{id}`, `PUT /creches/{uid}`, `PUT /admin/verify/creches` | ⚠️ | Same photo issue. "Manage bookings" link uses wrong type (`creche`). |
| 6.11 | NGO detail + edit + verify | `...type=ngo` | `GET /ngo/{id}`, `PUT /ngo/{uid}`, `PUT /admin/verify/ngo` | ⚠️ | Same photo issue. |
| 6.12 | Service provider detail + edit + verify | `...type=serviceProviders` | `GET /services/{id}`, `PUT /services/{uid}`, `PUT /admin/verify/services` | ⚠️ | Includes bank/UPI fields. Same photo issue. |
| 6.13 | Place detail + edit + publish | `...type=places` | `GET /places/{uid}` (fallback `/managePlaces/list`), `PUT /managePlaces/update` | ✅ | Type/policy/amenities/status/source enums, hours, attributes JSON, geo, photos (set profile / remove). "Verified" = PUBLISHED. |
| 6.14 | Manage user | `/dashboard/manage_user?username=` | `GET /user?userName=`, `PUT /admin/verify/user`, `DELETE /cognitoAdminOperations/deleteUser`, `PUT .../disableUser`, `.../enableUser`, `.../signoutUserGlobally` | ❌/⚠️ | View profile, associations, devices, photos; verify and delete work. **Disable / Enable / Sign-out-globally send no token header (broken).** |
| 6.15 | All bookings | `/dashboard/all-bookings` | `GET /bookings?pageNo&pageSize=50&useQueryFilter=true` | ✅ | Server pagination, grid filters. |
| 6.16 | Bookings by type / provider | `/dashboard/BookingTable?type=&uid=` | `GET /bookings?serviceType=&serviceUID=` | ⚠️ | Vet bookings OK; creche menu link uses `type=creche` (likely returns none). |
| 6.17 | Booking detail + status change | `/dashboard/bookingDetail` | `GET /bookings/{type}/{uid}`, `PUT /manageBookings/updateStatus` | ✅ | Confirm / Reject / Completed / Cancel. |
| 6.18 | Blog CMS | `/dashboard/portal_blogs`, `/dashboard/BlogView?id=` | `GET/POST/PUT/DELETE /blogs`; S3 upload (Amplify Storage) | ✅ | Quill editor; pasted images auto-uploaded to S3; HTML stored base64 in record + S3. |
| 6.19 | Events CMS | `/dashboard/portal_events`, `/dashboard/EventsView?id=` | `GET /web/events`, `GET/POST/PUT/DELETE /events` | ⚠️ | Create/edit/delete with cover image (base64). Token read at module load (may be missing). |
| 6.20 | Register | `/register` | — | 🚧 | Non-functional form. |
| 6.21 | Pet services work queue (agents + admins) | `/dashboard/pet-services/queue` | `/petServices/getAgentQueueStats`, `listPetRegistrations`, `listInsuranceApplications`, `claimWorkItem`, `releaseWorkItem`, `assignWorkItem` | ✅ | Counters, two tabs, Unassigned/Mine/All + status, claim/release, admin assign (2026-12-02). |
| 6.22 | Registration certificate review | `/dashboard/pet-services/registration?uid=` | `getPetRegistration`, `reviewPetRegistration`, `getDocumentUrl` | ✅ | Verify / reject with reason / revoke (admin); per-document decisions; documents open only after claiming. |
| 6.23 | Insurance application processing | `/dashboard/pet-services/application?uid=` | `getInsuranceApplication`, `updateInsuranceApplicationStatus`, `shareInsuranceQuote`, `recordInsurancePayment`, `createPolicyUploadUrl`, `issueInsurancePolicy`, `getInsurancePolicy` | ✅ | Review → request documents / quotes → offline payment → sent to insurer → issue policy (signed uploads). |
| 6.24 | Appointments desk | `/dashboard/pet-services/appointments` | `listAppointments`, `updateAppointmentStatus`, `rescheduleAppointment`, `getAppointmentAvailability`, `searchAppointmentCenters` | ✅ | Day view per center; confirm/reject/cancel; completed/no-show after the slot; reschedule. |
| 6.25 | Pet services setup (admins) | `/dashboard/pet-services/settings` | `getPetServicesHealth`, `save/listDocumentType(s)`, `get/saveAppSetting`, `save/listAppointmentType(s)`, `searchAppointmentCenters`, `saveAppointmentCenter` | ✅ | Readiness card, document catalog, requirements per process (version check), appointment types, centers. |

## 7. Platform / cross-cutting

| Capability | Status | Notes |
|-----------|--------|-------|
| Environment-based API (prod vs dev) | ✅ | Chosen by `NODE_ENV`. |
| Media via CloudFront + signed-S3 fallback | ✅ | `resolveS3UrlForDisplay`, `tryGetSignedPublicUrl`. |
| Responsive layout / mobile nav | ✅ | Burger menu, mobile profile menu. |
| Toast notifications | ✅ | react-toastify (older screens still use `alert`). |
| Automated tests | ❌ | None. |
| Payments | ❌ | Not implemented (bookings record an expected amount only). |
| Profile editing / user settings | ❌ | Not implemented on web. |
| Social feed / posts | ❌ | "Post about your pet" placeholder only. |

---

### Summary
- **Production-ready:** vet/daycare discovery, blogs, events, auth, my pets, pet profile, bookings (creche), my bookings, most of Lost & Found, places admin, blog CMS, booking management.
- **Usable with known defects:** add-pet (fixed location), vet booking (free vets), L&F detail pages (first-page lookup), admin vets/creches tables, provider edits (photo auto-approve), events CMS.
- **Broken:** admin Disable / Enable / Global sign-out of users.
- **Not built yet:** online checkout/payments, terms content, admin dashboard metrics, chat, video reels, register page. (Marketplace browsing + catalog, community photo posts and profile editing are built — see PROJECT_CONTEXT phase notes.)
