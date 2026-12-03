# FEATURE GAP PLAN — milo-web vs milo-base

Compares everything the milo-base backend supports with what milo-web exposes today, and lays out a phased plan to close the gaps.
Prepared 2026-11-28. Sources: milo-base `.project-context/API_CONTEXT.md` + `PROJECT_CONTEXT.md`, `db-constants.js` `REST_API_ACTION_TYPES`, backend feature notes, and the full milo-web code read (see `FEATURES.md`).
Constraint: stay on the current React + CRA stack (no new frameworks), per the 2026-11-28 decision.

Legend: ✅ Supported · ⚠️ Partial / defective · ❌ Missing on web · ⛔ Intentionally not for web (dev/internal)
Effort (frontend only, one developer): **S** ≤ 2 days · **M** 3–5 days · **L** 1–2 weeks · **XL** > 2 weeks

---

## 1. Coverage scorecard

Counts match the rows in section 2 (⛔ rows excluded).

| Domain | Capabilities | Web ✅ | Web ⚠️ | Web ❌ | Coverage |
|---|---|---|---|---|---|
| Auth & account | 8 | 8 | 0 | 0 | Complete (profile photo 2026-12-03) |
| Discovery & search | 14 | 14 | 0 | 0 | Complete (activists directory + pet search 2026-12-03) |
| Pets & adoption | 8 | 7 | 1 | 0 | High (AI breed detection: OpenAI account out of credits) |
| Pet matching | 8 | 8 | 0 | 0 | Complete (blocked-pets list + match notes 2026-12-03) |
| Bookings | 8 | 8 | 0 | 0 | Complete (customer cancel 2026-12-03; edit/reschedule intentionally not offered) |
| Reviews / ratings / likes / favourites / comments | 5 | 5 | 0 | 0 | Complete (likes/comments with Phase 4.1) |
| Lost & Found | 12 | 12 | 0 | 0 | Complete (claims-sent live 2026-12-02) |
| Zeals (posts / reels feed) | 3 | 3 | 0 | 0 | Complete (video reels with hls.js 2026-12-03) |
| Chat (WebSocket) | 4 | 0 | 1 | 3 | None (waiting on chat) |
| Notifications | 8 | 8 | 0 | 0 | Complete (admin broadcast Phase 5.4, 2026-12-01) |
| Provider self-service | 9 | 9 | 0 | 0 | Complete (owners see their listings' reviews 2026-12-03) |
| Content & reference data | 4 | 4 | 0 | 0 | Complete (pet/breed lookup fixed 2026-12-03) |
| Admin panel | 17 | 16 | 1 | 0 | High (booking verification 2026-12-03; user disable/enable/sign-out: gateway routes to the wrong Lambda — parked) |
| **Total** | **108** | **102** | **3** | **3** | **≈94% full, ≈97% incl. partial** (reconciled 2026-12-03) |

---

## 2. Detailed matrix by domain

### 2.1 Auth & account
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Sign in (Firebase: Google/Facebook/phone/email) | Firebase + `GET /loggedInUser`, `POST /user` | ✅ | |
| Admin sign in (Cognito) | `POST /auth/signIn` | ✅ | |
| Browser device registration | `PUT /userOperations/updateDeviceDetails` | ✅ | |
| Edit my profile (name, about, photo, location) | `PUT /user` | ✅ | `/profile` (Phase 1.3): name, phone, about, location + optional coordinates. Profile photo (2026-12-03): "Add/Change photo", resized to 512px JPEG client-side, sent as base64 `photos[{isProfile, image}]` (other photos kept). Verified live 2026-12-03. NB reads return the isProfile photo as `profilePhoto` (removed from `photos[]`) — always read `profilePhoto`; edit forms put it back first (listings, catalog items fixed the same day — saving an edit used to replace the cover photo). |
| My addresses | `GET/POST/PUT/DELETE /addresses` | ✅ | `/profile` addresses section (Phase 1.3) — enables `lost_pet_alert` for web users. |
| Delete my account | `DELETE /user` (full cascade) / IDP `deleteAccount` | ✅ | Phase 1.6: /profile danger zone (type DELETE) → `DELETE /user` cascade + Firebase `deleteUser` (best-effort). |
| Unregister device on logout | `/notifications/unregisterDevice` | ✅ | `AuthContext.signOut` (Phase 1.2). |
| Report a user | `POST /reportUser` | ✅ | Phase 4.4 `ReportUserButton` (dialog: category + details) on community posts/comments, other users' pet profiles, L&F report details. Backend fixed (NEEDS DEPLOY): any user could list every report (`?useQueryFilter=true`) and edit/delete anyone's report; category/self/unknown-user unvalidated. |
| Cognito sign-up / forgot / change password | `/auth/*` IDP ops | ⛔ | Public web uses Firebase; Cognito only for admins (forgot-password for admins is a nice-to-have). |

### 2.2 Discovery & search
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Vet directory | `GET /web/vets` | ✅ | |
| Creche directory | `GET /web/creches` | ✅ | |
| Service providers directory (grooming van, dog walker, dog trainer…) | `GET /services`, `/web/services` | ✅ | Phase 2.3 `/pet-services` (signed-in; `/web/services` route missing on gateway) + booking request (`POST /bookings/services`, ₹0, provider confirms) + reviews. |
| NGO directory | `GET /ngo` | ✅ | Phase 2.4 `/ngos` (public `/web/ngo`), donate/adoption info, reviews. |
| Activists directory | `GET /activists`, `GET /web/activists` | ✅ | 2026-12-03 `/activists` ("Rescue Activists" in the nav): verified activists only, search / city / animal filters, profile modal. Signed in → `/activists` with phone/email; signed out → public `/web/activists` (backend `GUEST_READ_RULES`: verified only, no mobile/email). Public route live on dev 2026-12-03; guest rule verified live (unverified hidden, mobile/email/idProof removed). |
| Pet-friendly places directory (map/near me) | `GET /places`, `GET /places/{uid}` | ✅ | Phase 2.2 `/places` (signed-in: gateway 401 without token): type/policy/city filters, near me 10 km, detail modal + reviews/favourites. |
| Marketplace shops | `GET /market` (+ inline catalog) | ✅ | Phase 3.5 `/marketplace` (signed-in; no `/web/market` route): shop list + filter, shop modal with ACTIVE catalog + reviews. Shop detail via `GET /market?uid=` (no `/market/{uid}` route on the gateway). |
| Full-text provider search (fuzzy, typo-tolerant) | `GET /userOperations/searchProviders` | ✅ | Phase 2.6 `/search?q=` (navbar "Search", signed-in): grouped results, opens vet/day-care/provider/NGO modals. Note: NOT typo-tolerant on dev ("groming" → 0). |
| Pet search | `/userOperations/searchPets` | ✅ | 2026-12-03: `/search` includes pets ("Everything" = providers + pets; "Pets" type = pets only); a hit opens the read-only pet profile. Verified live (dog/labrador/cat queries). |
| Lost & Found full-text search (geo-ranked) | `/userOperations/searchLostAndFound` | ✅ | Phase 1.4 (merged with page results). |
| Places search | `/userOperations/searchPlaces` | ✅ | Phase 2.2 (merged with directory page; index lags new venues). |
| Product search | `/userOperations/searchMarketCatalog` | ✅ | Phase 3.5 "Find a product" tab (index lags new items until the sync job runs). |
| "Shops that carry X" | `/userOperations/searchMarketByItems` | ✅ | Phase 3.5, geo-ranked with "near me". |
| Personalized home feed (recent / frequent / recommended) | `GET /home` | ✅ | Phase 4.3 "For you" rails on `/home` for signed-in users (config `HOME_SECTIONS`): L&F near you, pets you may like, vets, day care, services, NGOs, shops, community, events; "Near me now" → `POST /home {lat,long}`. Backend fixed (NEEDS DEPLOY): home leaked owner-only fields (UPI/IFSC/govt ID/ID proof) to everyone incl. guests via /web/home, and showed unapproved zeals. |

### 2.3 Pets & adoption
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| List / view / create / edit my pets | `/pets` CRUD | ✅ | Edit was silently broken (full record sent → "Primary key shouldn't be part of request body"); fixed in Phase 1.5 (`petsApi.updatePetDetails` whitelist). |
| AI breed detection | `PUT /aiOperations/petDetection` | ⚠️ | Wired. The "pug" stub is gone (backend calls OpenAI gpt-4o with a JSON schema), but dev answers "Pet detection service is temporarily unavailable": the OpenAI account has **no credits** (429 `insufficient_quota` / `credit_balance_exhausted`, confirmed 2026-12-03 by a local run of the helper). Add credits at platform.openai.com → Billing. |
| Delete pet | `DELETE /pets/{uid}` | ✅ | Phase 1.5 (pet profile, owner only, confirm). |
| Toggle matching discovery | `PUT /match/enable` / `disable` | ✅ | Phase 1.5 "Show in matching" on the pet profile. |
| Mark available for adoption | `PUT /pets/{uid}` | ✅ | Now actually saves (Phase 1.5 fix). |
| Request to adopt a pet | `/manageAdoption/create` | ✅ | Phase 2.5 `/adopt`; gateway route added on dev 2026-12-02, verified end-to-end (e2e-flows adoption). |
| Adoption requests I sent / received | `/manageAdoption/list?role=requested\|received` | ✅ | Phase 2.5 `/adoption-requests` (verified 2026-12-02). |
| Accept / reject / withdraw adoption request | `/manageAdoption/updateStatus` | ✅ | Phase 2.5 (verified 2026-12-02). Note: an ACCEPTED request can still be WITHDRAWN — product decision. |

### 2.4 Pet matching
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Discover pets | `GET /match/find` | ✅ | No filter UI yet (`findMatchPets` already accepts petType/gender/breed/age/weight). |
| Send match request (♥) | `POST /match/sendRequest` | ✅ | 2026-11-30. |
| Not interested (✕) | `/match/noMatch` | ✅ | 2026-11-30. |
| Accept / reject / cancel request | `/match/acceptRequest`, `rejectRequest`, `cancelRequest` | ✅ | `/match-making/requests`, INITIATED only. |
| Requests sent / received / matches | `/match/sent`, `/match/received`, `/match/matches` | ✅ | Matches tab derived from received + sent (same data as `/match/matches`). |
| Block / unblock pet | `/match/block`, `/match/unblock` | ✅ | Block from a request card; "Blocked" tab in Match requests lists every (my pet → blocked pet) pair with Unblock (2026-12-03, block/unblock round-trip verified live). |
| Comments on a match | `/match/updateComments` | ✅ | 2026-12-03: each request card in Match requests shows the other owner's note and lets me add / edit mine (requester → `initiaterComments`, owner → `followerComments`). The old `matchRequestBody(...)` crash was already fixed; added a 500-char limit (`MATCH_COMMENTS_CONFIG`). Live 2026-12-03: wrong-side, empty and over-500 notes refused. |
| Choose which of my pets is matching | `uid` param on `/match/find` | ✅ | "Matching as" selector. |

### 2.5 Bookings
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Book creche | `POST /bookings/creches` | ✅ | |
| Book vet | `POST /bookings/vets` | ✅ | Free vets book at ₹0 (fixed); local-calendar date checks (review fix 2026-12-01). |
| Book services (grooming van / walker / trainer) | `POST /bookings/{serviceType}` | ✅ | Phase 2.3 booking request from `/pet-services` (`POST /bookings/services`, ₹0, provider confirms). |
| My bookings | `GET /bookings` | ✅ | |
| Edit / reschedule my booking | `PUT /bookings/{type}/{uid}` | ⛔ | Product decision 2026-12-02: customers can't edit/reschedule — cancel and book again. Backend refuses the booker on generic PUT/DELETE (`booking-rules.authorizeGenericBookingWrite`). |
| Cancel my booking | `PUT /manageBookings/updateStatus?status=CANCELED` | ✅ | 2026-12-03: "Cancel booking" in My Bookings while CREATED / CONFIRMED / APPROVED and before the service day ends (`BOOKING_SELF_SERVICE_CONFIG`, enforced by the backend; provider notified). Verified live 2026-12-03 (9/9: create, edit/delete/other-status refused, cancel, double-cancel refused, past date refused). |
| Provider: incoming bookings | `GET /bookings?serviceOwner=me` | ✅ | Phase 3.3 `/provider-bookings` (see 2.11). |
| Provider: confirm / reject / complete | `PUT /manageBookings/updateStatus` | ✅ | Phase 3.3 lifecycle actions (backend transition guard). |
| Admin: all bookings + status | `GET /bookings`, `updateStatus` | ✅ | |

### 2.6 Social interactions (reviews, ratings, likes, favourites, comments)
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Ratings on vets/creches/services/places/NGOs/pets | `/ratings/{type}/{uid}` | ✅ | Phase 2.1: the 1–5 rating lives on the review (one record per user); average computed from reviews (`summary` counts are stale on dev). Separate `/ratings` unused. |
| Reviews | `/reviews/{type}/{uid}` | ✅ | Phase 2.1 `EntityReviews` in vet + creche modals (signed-in only — reads are behind the authorizer). |
| Favourites + "My favourites" | `/favourites/{type}/{uid}` | ✅ | Phase 2.1 toggle + `/favourites` page (`GET /favourites/{type}` = mine). |
| Likes | `/likes/{type}/{uid}` | ✅ | Phase 4.1 on community posts (`/likes/static_zeal/{uid}`, optimistic toggle). |
| Comments | `/comments/{type}/{uid}` | ✅ | Phase 4.1 on community posts — backend allows ONE comment per user per post (metadata dedupe), so the UI edits "your comment". |

### 2.7 Lost & Found
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| List / filter reports | `GET /lostAndFound` | ✅ | |
| Report lost / found pet | `POST /lostAndFound` | ✅ | |
| Report detail | `GET /lostAndFound/{uid}` | ✅ | Fetch by id (Phase 0). |
| Edit / close my report | `PUT /lostAndFound/{uid}` | ✅ | Phase 1.4: edit modal; close FOUND → RESOLVED. |
| Delete my report | `DELETE /lostAndFound/{uid}` | ✅ | Phase 1.4. |
| Sightings: add / list | `POST/GET /reports/{id}/sightings` | ✅ | |
| Mark reunited | `PATCH /lostAndFound/{uid}/reunited` | ✅ | |
| Claim found pet ("might be mine") | `POST /claim-requests` | ✅ | |
| Claims received + accept/reject | `GET /claim-requests/received`, `PATCH /claim-requests/{id}` | ✅ | |
| Claims I sent (status tracking) | `GET /claim-requests/sent` | ✅ | Phase 1.4 tab; gateway route + authorizer fixed on dev 2026-12-02, claim create → accept → sent verified end-to-end. |
| Full-text, geo-ranked search | `/userOperations/searchLostAndFound` | ✅ | Phase 1.4: merged with page results (index lags new reports). |
| Lost-pet alert / sighting / claim push → open the right page | FCM templates | ✅ | Phase 1.2 SW click-through + route map. |

### 2.8 Zeals — community posts & reels
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Image posts | `/staticZeal` CRUD | ✅ | Phase 4.1 `/community` composer (caption, story, ≤5 Firebase photos, optional pet) + "My posts" with review state + delete. "Post about your pet" quick action opens it. Pre-moderated: visible after admin approval (`/admin/verify/static_zeal`). |
| Video reels (HLS) | `/videoZeal`, `GET /zeals/find?type=VIDEO` | ✅ | 2026-12-03 (hls.js approved): "Reels" tab in `/community` (approved + transcoded reels) and inline players in admin moderation. `components/HlsVideo`: native HLS where supported, else hls.js (lazy-loaded; segments load on play). Source order: `processedVideoFile` → `files[]` VIDEO → `videoFile`. Verified in headless Chrome both ways. Dev data: only 1 reel has a working HLS URL (QA nginx); others point at dead hosts or a malformed `.\http:\…` path. Uploading reels from the web isn't built. |
| Feed | `GET /zeals/find` | ✅ | Phase 4.1. Backend rewritten (routing on the literal gateway resource, union records, false error, pagination, verified-only) — NEEDS DEPLOY; web falls back to the verified records of the generic collection until then. |

### 2.9 Chat
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Real-time 1:1 chat (text, image, reply, edit, delete) | milo-chat WebSocket | ❌ | **Phase 4.2 BLOCKED (2026-12-01).** The live app chat is Firestore (`chats/{chatId}` with `userIds` = refs to `users/<firebaseUid>`, subcollection `chatMessages` {message, uidOfSender, nameOfSender, timeStamp, imageUrls, imageCount}; push via the `onChatMessageCreated` Cloud Function → `/notifications/chatMessage`). The rest of the contract (chat-doc fields such as last message / seen-by, how a room is created and listed, Firestore security rules) lives in milo-flutter, which isn't in this workspace — writing guessed documents could break mobile chat. Needs the milo-flutter chat schema + rules. |
| Chat partners (eligible / existing) | `/userOperations/eligibleChatPartners`, `existingChatPartners` | ❌ | Eligible = match partners + booking partners. |
| Block / unblock in chat | WS `block` / `unblock` | ❌ | |
| L&F match room | WS `initiateChat` | ⚠️ | Page is a stub. |

### 2.10 Notifications
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Register browser for push | `updateDeviceDetails` | ✅ | |
| Notification inbox (bell) | `/notifications/inbox` | ✅ | `/notifications`: category tabs, unread-only, load more (Phase 1.2, 2026-11-30). |
| Unread badge | `/notifications/unreadCount` | ✅ | Navbar bell (desktop + mobile), `NotificationsContext`. |
| Mark read / mark all read / delete | `/notifications/markRead`, `markAllRead`, `delete` | ✅ | |
| Foreground toast for live pushes | FCM `onMessage` | ✅ | Clickable toast + badge refresh. |
| Click-through deep links | template `page` + params | ✅ | `notificationRoutes.js`; SW → `/notifications/open`. Chat/adoption/review/registration/insurance pages not on web yet → inbox. |
| Unregister on logout | `/notifications/unregisterDevice` | ✅ | |
| Admin broadcast (templates, audiences) | `POST /notifications/trigger` | ✅ | Phase 5.4 `/dashboard/broadcast`. |

### 2.11 Provider self-service (vets, creches, NGOs, service providers, shops, places)
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Register as vet / creche / NGO / service / activist | `POST /vets`, `/creches`, `/ngo`, `/services`, `/activists` | ✅ | Phase 3.1 `/list-your-business` (vets, creches, NGOs, services; activists not offered — needs an ID-proof upload flow). New listings `verified=false`. |
| Prefill from Google Maps | `/userOperations/searchGooglePlaces`, `googlePlaceDetails` | ✅ | Phase 3.1 (vets/creches/NGOs), attribution shown, already-listed places blocked. |
| Edit / delete my listing | `PUT/DELETE /{type}/{uid}` | ✅ | Phase 3.2 `/my-listings`. NOTE: owner edits do NOT reset `verified` (only create sets false) — product decision pending. |
| Incoming bookings + status | `GET /bookings`, `updateStatus` | ✅ | Phase 3.3 `/provider-bookings`: per-listing tabs + stage buckets + lifecycle actions. Uses `manageBookings/providerSummary|providerBookings` (in repo, NOT yet deployed → web falls back to listings + received bookings). Legacy bookings without `serviceOwner` still need a backfill. |
| Submit a pet-friendly place | `POST /managePlaces/create` | ✅ | Phase 3.4: "Pet-friendly place" type in /list-your-business (Google prefill, amenities, contact); lands in PENDING_REVIEW. |
| My places | `GET /managePlaces/list` | ✅ | Phase 3.4: in /my-listings with status (Published / Awaiting review / Draft / Closed); owner can set Draft / Closed / resubmit. |
| Create / manage my shop | `/market` CRUD | ✅ | Phase 3.5 via List your business / My listings (`LISTING_TYPES.market`; edit/delete through `/crud/market/{uid}` — gateway has no `/market/{uid}`). |
| Manage shop catalog (products, stock, photos) | `/manageMarketCatalog/{action}` | ✅ | Phase 3.5 `/my-listings/catalog/:marketId` (add/edit/delete, price, category, visibility, stock, photos). |
| Listing reviews & ratings | metadata routes | ✅ | 2026-12-03: each listing in My listings shows its star average + count and expands to the read-only review list (`pages/Listings/ListingReviews`). Owner can read others' reviews — verified live. |

### 2.12 Content & reference data
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Blogs (public + admin CMS) | `/web/blogs`, `/blogs` | ✅ | |
| Events (public + admin CMS) | `/web/events`, `/events` | ✅ | |
| AI image upload helper | `/commonOperations/uploadFile` | ⛔ | Web uploads directly to Firebase/S3 — fine. |
| Location lookup (country/state/city) | `GET /lookup/{country\|state\|city}` | ✅ | Phase 2.7: Vets/Day care search + autocomplete use all 4,080 lookup cities (cached 7 days); profile/address forms suggest country → state → city. |
| Pet / breed lookup | `GET /lookup/pets\|petBreeds` | ✅ | Backend fixed 2026-12-03 (route param `entityType` was never read, and both actions ran a copy of the zeals feed): now served from the `meta` breed records (`PET_LOOKUP_CONFIG`); dev `meta` table was empty → seeded with the project's dummy data (dog 30, cat 20 breeds). Web: type/breed suggestions (`components/PetLookupDatalists`, free text still allowed) in Add pet, Pet profile edit, L&F wizard, L&F edit and L&F filters. Verified live 2026-12-03 (guest: cat 20 / dog 30 breeds, query filter, petType required). |

### 2.13 Admin panel
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Verify vets / creches / NGOs / services / users | `PUT /admin/verify/{type}` | ✅ | |
| Edit vets / creches / NGOs / services | `PUT /{type}/{uid}` | ✅ | Undecided photos stay undecided (no `verified` sent). Admin tables (vets, creches, services, NGOs, users) load 50 rows per page as you scroll, keep filling until the grid scrolls, and offer "Load all (for filtering)" (`useScrollPagedRows`, 2026-12-03; verified in headless Chrome with page size 5). Open: nothing reads a photo's `verified` flag yet — public pages show every photo, including rejected ones (proposal in section 4). |
| Places moderation (approve / edit / close) | `/managePlaces/*` | ✅ | Phase 5.6 `/dashboard/places-review` ("Places to review"): the places table pre-filtered to PENDING_REVIEW (row → existing detail/approve page). |
| User management (verify, delete) | `/user`, `/cognitoAdminOperations/*` | ⚠️ | Disable / enable / global sign-out broken (no token). |
| Bookings oversight + status | `/bookings`, `updateStatus` | ✅ | |
| Blogs / events CMS | `/blogs`, `/events` | ✅ | |
| Verify activists | `PUT /admin/verify/activists` | ✅ | Phase 5.5 `/dashboard/all-activists`: search, verified filter, details row (ID proof on file?), verify / unverify with reason. |
| Shops + catalog oversight | `/market`, `/manageMarketCatalog` | ✅ | Phase 5.5 `/dashboard/all-shops`: same table + verify, full catalog (every status) in the row with Hide/List and Delete (owner-or-admin API). |
| Zeal moderation (approve / reject / block / remove, with audit trail) | `/supervisorOperations/{entity}/{action}` | ✅ | Phase 5.1 `/dashboard/community` (photo posts / video reels, Pending · Published · Rejected tabs, approve / reject+reason / block+reason / unblock / delete). Uses `/supervisorOperations` (audit comments) and falls back to `/admin/verify/{static_zeal\|video_zeal}` while the gateway lacks that route (no audit note). |
| Reported users queue | `GET/PUT/DELETE /reportUser` | ✅ | Phase 5.2 `/dashboard/reports`: grouped by reported user (open first), per-report Actioned / Dismiss / Reopen + admin note, "Manage user" link. Backend (NEEDS DEPLOY): `status` OPEN/ACTIONED/DISMISSED + server-stamped reviewer; admin PUT limited to status/adminNote. |
| Lost & Found moderation (view all, remove spam) | `/lostAndFound` | ✅ | Phase 5.3 `/dashboard/oversight` Reports tab: every report (both scopes), status filter with counts, open publicly, admin delete. |
| Adoption & claim oversight | `/manageAdoption/list`, `/claim-requests` | ✅ | Phase 5.3 Claims + Adoption tabs; admins-only `?scope=all` / `?role=all` deployed and gateway routes live (verified 2026-12-02). |
| Notification broadcast console | `POST /notifications/trigger` | ✅ | Phase 5.4 `/dashboard/broadcast`: Announcement / Service update to one user, several users or everyone (confirm), title/message/https image, preview, session history with delivery summary; defaults to a test send to me. |
| Run booking reminders manually | `/notifications/runBookingReminders` | ✅ | 2026-12-03: "Run reminders now" card on `/dashboard/broadcast` (shows scanned / due / newly notified). Verified live: admin ok, regular user refused. |
| Support impersonation (sandbox mode) | headers `enable-sandbox-mode`, `sandbox-username` | ✅ | Phase 5.7 `/dashboard/support-view` (+ "Support view" on Manage user): read-only view of a user's profile, pets, bookings made/received, listings, L&F reports, inbox. Acknowledgement required; headers sent per request only; backend audits every sandboxed request. Not a global "view as" (sandbox replaces the backend user, which would break admin endpoints). |
| Booking verification | `PUT /admin/verify/bookings` | ✅ | Built 2026-12-03: backend allows it via `ADMIN_VERIFIABLE_RECORD_TYPES` (stamps verifiedAt/verifiedBy, cleared on unverify; clients can't write any of the three). Admin booking page shows the state + "Mark verified / Remove verification"; customers see "✓ Verified by Milo" in My Bookings. Verified live 2026-12-03 (admin verify/unverify with stamps; customer and non-admin refused). |
| Dashboard metrics | `GET /admin/metrics` | ✅ | Phase 5.8 `/dashboard` overview cards (attention badges + links). New backend action (NEEDS DEPLOY; gateway `/admin/{action}` already routes it) driven by `ADMIN_METRICS_CONFIG`; until deployed the page shows a notice. |
| Pet registration + insurance: agent work queue | `/petServices/{getAgentQueueStats,listPetRegistrations,listInsuranceApplications,claimWorkItem,releaseWorkItem,assignWorkItem}` | ✅ | Phase 6 (W2) `/dashboard/pet-services/queue`: counters, Registrations / Applications tabs, Unassigned · Mine · All + status, oldest activity first, claim / release, admin assign. |
| Registration certificate review | `getPetRegistration`, `reviewPetRegistration`, `getDocumentUrl` | ✅ | Phase 6 (W2) `/dashboard/pet-services/registration?uid=`: duplicate-number warning, documents (open after claim), per-document accept/reject, verify / reject (reason) / revoke (admin), internal note, timeline. |
| Insurance application processing | `getInsuranceApplication`, `updateInsuranceApplicationStatus`, `shareInsuranceQuote`, `recordInsurancePayment`, `createPolicyUploadUrl`, `issueInsurancePolicy`, `getInsurancePolicy` | ✅ | Phase 6 (W3) `/dashboard/pet-services/application?uid=`: status buttons per workflow, quotes (blocked until the certificate is verified), offline payment (amount locked to the accepted quote), policy issue with signed PUT uploads, read-only policy. |
| Appointments desk | `listAppointments`, `updateAppointmentStatus`, `rescheduleAppointment`, `getAppointmentAvailability` | ✅ | Phase 6 (W4) `/dashboard/pet-services/appointments`: center + date range day view, confirm / reject / cancel, completed / no-show after the slot, reschedule slot picker, link to the certificate. |
| Pet services setup (admin) | `getPetServicesHealth`, `listDocumentTypes`/`saveDocumentType`, `getAppSetting`/`saveAppSetting`, `listAppointmentTypes`/`saveAppointmentType`, `searchAppointmentCenters`/`saveAppointmentCenter` | ✅ | Phase 6 (W5) `/dashboard/pet-services/settings`: readiness card, document catalog (deactivate, never delete), requirements per process with version-conflict reload, appointment types, centers (hours, holidays, per-type overrides). |
| DB/test actions, auth keys | `/testAction/*`, `/authKeys/*` | ⛔ | Never expose on web. |

---

## 3. Delivery plan

Each phase is shippable on its own. Phases 1–3 need **no backend changes** except where flagged.

### Phase 0 — Stabilize what exists (≈1 week) — ✅ DONE 2026-11-29 (signed-in/admin flows pending live test)
Extra fix found during Phase 0: L&F browse for signed-in users returned only their own reports (missing `useQueryFilter=true`).
Fix the defects already documented in `PROJECT_CONTEXT.md` before adding features.
| # | Item | Effort |
|---|---|---|
| 0.1 | Shared `apiClient` (axios instance, token interceptor, `response.record` + `status:"error"` normalization) and single `getAuthToken`; migrate touched utils | M |
| 0.2 | Fix disable / enable / global sign-out user calls | S |
| 0.3 | Events util: read token per call | S |
| 0.4 | Admin vets/creches tables → authenticated paginated endpoints | S |
| 0.5 | `creche` → `creches` booking type | S |
| 0.6 | L&F detail / sighting / claim pages → `GET /lostAndFound/{uid}` | S |
| 0.7 | Remove hard-coded pet location (use profile/address or GPS, or omit) | S |
| 0.8 | Don't auto-approve undecided photos; free vet booking; sighting time zone; header dropdown crash; dead scripts in `index.html`; L&F "Page 0" | S |

### Phase 1 — Finish half-built journeys (≈3 weeks) — backend ready
| # | Feature | APIs | Effort | Why now |
|---|---|---|---|---|
| 1.1 | **Pet matching actions**: ♥ send request, ✕ no-match, pick "matching as" pet, filters; Requests page (sent / received / matches, accept / reject / cancel, block) | `/match/*` | L | Carousel buttons currently do nothing. |
| 1.2 | **Notification centre**: bell + unread badge, inbox page, mark read/all, delete; foreground toast; SW click-through routing; unregister device on logout | `/notifications/*` | M | Backend inbox is live; users currently miss in-app history. |
| 1.3 | **My profile edit + addresses** | `PUT /user`, `/addresses` | M | Enables lost-pet alerts for web users. |
| 1.4 | **Lost & Found completion**: edit/close/delete my report, "Claims I sent" tab, switch search to `searchLostAndFound` | `/lostAndFound/{uid}`, `/claim-requests/sent`, search | M | |
| 1.5 | **Pet management**: delete pet, discovery on/off toggle | `/pets/{uid}`, `/match/enable\|disable` | S | |
| 1.6 | **Delete my account** (with confirm + data warning) | `DELETE /user` | S | Privacy / store-policy requirement. |

### Phase 2 — Trust & discovery (≈4 weeks) — backend ready
| # | Feature | APIs | Effort |
|---|---|---|---|
| 2.1 | **Reviews & ratings** component (reusable) on vets, creches, services, places, NGOs; **Favourites** + "My favourites" page | metadata routes | L |
| 2.2 | **Pet-friendly places** directory: list + near-me + filters (type, policy, amenities) + detail page | `GET /places`, `searchPlaces` | M |
| 2.3 | **Service providers directory** (grooming van, walkers, trainers) + booking checkout | `/web/services`, `POST /bookings/{type}` | L |
| 2.4 | **NGO directory** + NGO detail | `/ngo` | M |
| 2.5 | **Adoption**: browse adoptable pets (`searchPets?availableForAdoption=true`), request to adopt, my sent/received requests, accept / reject / withdraw | `searchPets`, `/manageAdoption/*` | L |
| 2.6 | **Unified search bar** on top of `searchProviders` (typo-tolerant) | `searchProviders` | M |
| 2.7 | Location lookup instead of hard-coded cities | `/lookup/country\|state\|city` | S |

Backend dependency: **schedule the `search_index` sync jobs** (milo-jobs cases 7/8) — `searchPlaces`, `searchPets`, `searchLostAndFound`, market searches return empty until synced.

### Phase 3 — Provider portal (≈4–5 weeks) — backend ready
| # | Feature | APIs | Effort |
|---|---|---|---|
| 3.1 | "List your business" wizard (vet / creche / NGO / service / activist) with **Google Maps prefill** + photo upload | entity POST, `searchGooglePlaces`, `googlePlaceDetails` | L |
| 3.2 | "My listings" — edit / delete, verification status banner (edits reset verification) | entity PUT/DELETE | M |
| 3.3 | **Provider bookings inbox** — confirm / reject / complete | `GET /bookings`, `updateStatus` | M |
| 3.4 | Submit a pet-friendly place + "My places" | `/managePlaces/create\|list\|update\|delete` | M |
| 3.5 | **Marketplace**: shop pages with catalog, product search, "shops that carry X"; shop owner catalog manager | `/market`, `/manageMarketCatalog/*`, `searchMarketCatalog`, `searchMarketByItems` | XL |

Backend notes: backfill `serviceOwner` on legacy bookings; market collection is currently empty; Google Places has no per-user rate limit (add API Gateway throttling).

### Phase 4 — Community (≈5–6 weeks) — backend fixes needed
| # | Feature | APIs | Effort | Backend prerequisite |
|---|---|---|---|---|
| 4.1 | **Zeals feed** — post image/video about your pet ("Post about your pet"), feed, likes, comments | `/staticZeal`, `/videoZeal`, `/zeals/find`, likes/comments | XL | Fix zeals-service bugs #21/#22; HLS playback via native `<video>` (Safari) / hls.js would be a new library — **needs approval** under the React-only decision, or images-only first. |
| 4.2 | **Chat** — partners list, 1:1 messaging, images, block; L&F match room uses it | milo-chat WebSocket, chat partner APIs | XL | Expose WebSocket URL; confirm Firebase tokens accepted by `$connect` authorizer. |
| 4.3 | **Personalized home** — recent / frequent / recommended for logged-in users | `GET /home` | M | Activity processor job must run on schedule. |
| 4.4 | **Report user** from profiles, chat, posts | `POST /reportUser` | S | |

### Phase 5 — Admin completeness (≈3–4 weeks)
| # | Feature | APIs | Effort |
|---|---|---|---|
| 5.1 | Zeal moderation queue with audit comments | `/supervisorOperations/*` | M |
| 5.2 | Reported users queue | `/reportUser` | M |
| 5.3 | Lost & Found moderation (all reports, remove spam) + claims / adoption oversight | `/lostAndFound`, `/claim-requests`, `/manageAdoption/list` | M |
| 5.4 | Notification broadcast console (template, audience, preview, delivery report) | `POST /notifications/trigger` | M |
| 5.5 | Activists table + verify; shops & catalog oversight | `/activists`, `/market`, `/manageMarketCatalog` | M |
| 5.6 | Places "Pending review" queue view | `managePlaces/list?status=PENDING_REVIEW` | S |
| 5.7 | Support impersonation (sandbox) with explicit confirm + banner | sandbox headers | M |
| 5.8 | Dashboard metrics | **new backend endpoint required** | L (+ backend) |

### Phase 6 — Pet registration + insurance dashboard (W1–W6) — ✅ DONE 2026-12-02
Backend: milo-base `/petServices/{action}` (live on dev, E2E 43/43). Owner screens are the Flutter app's (out of scope here).
| # | Feature | Where |
|---|---|---|
| W1 | API module, verified dashboard role (agent/admin from `/loggedInUser`), agent sidebar, shared badge/timeline/documents/confirm components | `utils/Functions/PetServices/*`, `Panel/pages/PetServices/components/*`, `DashBoardPage.jsx` |
| W2 | Work queue + certificate review | `/dashboard/pet-services/queue`, `/registration?uid=` |
| W3 | Insurance application processing (quotes, payment, policy) | `/dashboard/pet-services/application?uid=` |
| W4 | Appointments desk | `/dashboard/pet-services/appointments` |
| W5 | Admin setup | `/dashboard/pet-services/settings` |
| W6 | 38 Jest tests + live dev check (30/30, reads + safe refusals) | see PROJECT_CONTEXT "Phase 6" |

---

## 4. Backend issues that affect the web roadmap
| Issue | Impact on web | Owner |
|---|---|---|
| ~~AI pet detection returns hard-coded "pug"~~ stub removed; OpenAI account out of credits (429 `credit_balance_exhausted`, 2026-12-03) | Add-pet and L&F AI prefill get no breed | Account owner: add OpenAI credits |
| Nothing reads a listing photo's `verified` flag | Public pages show every photo, including ones an admin rejected | Backend (proposal below) |
| Video reels' stored URLs: dead hosts (`milo.xo.je`, `zeals.milo.social`) and a malformed `.\http:\…` `processedVideoFile` (Windows `path.join` on a URL) | Most dev reels can't play | Backend data / transcoder |
| `search_index` sync jobs not scheduled | All new search features return empty / stale | Backend ops |
| ~~`lookup/pets` & `lookup/petBreeds` broken~~ ✅ fixed 2026-12-03 + dev `meta` seeded (deploy milo-api) | — | — |
| Zeals `find` pagination + false error status (#21, #22) | Blocks Phase 4 feed | Backend |
| ~~`match/updateComments` crash (#14)~~ ✅ already fixed in code; 500-char limit added 2026-12-03 | — | — |
| ~~Match status has no transition guard; self-match allowed~~ ✅ fixed in code 2026-11-30 (deploy milo-api) | — | — |
| ~~Readable uids collide within the same second; failed insert echoes unsaved record~~ ✅ fixed in code 2026-11-30 (deploy milo-api) | — | — |
| Notification send endpoints (`sendMsg*`) have no admin gate | Never call them from web; use `trigger` (admin) | Backend (security) |
| `PLACES_PUBLIC_STATUSES` includes PENDING_REVIEW | Unmoderated venues visible on public directory | Product decision |
| Legacy bookings missing `serviceOwner` | Provider inbox incomplete | Backend data backfill |
| `/cognitoAdminOperations/*` routed to milo-api (no handler); milo-auth expects `/idpAdminOperations/*` (no route) | Admin Disable / Enable / Global sign-out / Delete user fail for every client | Backend / API Gateway |
| ~~Dev API authorizer returns HTTP 500 for valid Cognito tokens~~ ✅ fixed 2026-11-29 by redeploying milo-auth | — | — |
| No analytics/metrics endpoint | Admin dashboard stays empty | Backend |
| ~~User cancel of own booking — allowed path unclear~~ ✅ decided 2026-12-02, built 2026-12-03 (cancel-only via `updateStatus`, deploy milo-api) | — | — |

### Proposal — listing photo moderation (undecided photos)
Today a photo's `verified` is tri-state only in the admin UI (true = accepted, false = rejected, absent = undecided), and
no reader uses it. Suggested design (backend-led, config-driven like `GUEST_READ_RULES`):
1. **Read rule** — for non-owner, non-admin readers drop photos with `verified === false`; config switch
   `SHOW_UNDECIDED_PHOTOS` (true = show undecided until reviewed, the least disruptive start; false = approved only).
   Owners see all photos with their state; admins see everything.
2. **Write rule** — only admins may set `photos[].verified` (strip it from owner writes, like `CLIENT_FORBIDDEN_AUTH_FIELDS`);
   when an owner re-saves photos, keep the admin's decision for URLs that didn't change, new URLs start undecided.
3. **Review queue** — `pendingPhotoCount` on listing summaries → a "Photos to review" filter in the admin tables and an
   "Approve all pending" action on the detail page.
4. **Owner feedback** — My listings shows "photo not approved" on rejected photos so owners can replace them.

---

## 5. Recommended order & totals
1. **Phase 0** (1 wk) — stability, shared API client.
2. **Phase 1** (3 wk) — matching, notifications, profile/addresses, L&F completion: biggest user value for least effort, zero backend work.
3. **Phase 2** (4 wk) — reviews/ratings, places, services, adoption, search (needs sync job scheduled).
4. **Phase 3** (4–5 wk) — provider portal + marketplace.
5. **Phase 4** (5–6 wk) — zeals, chat, home feed (backend fixes first).
6. **Phase 5** (3–4 wk) — admin completeness (runs in parallel with 3/4 if a second developer is available).

Total ≈ **20–23 weeks** for one frontend developer; ≈ 12–14 weeks with two (admin track parallel). Estimates are rough and assume backend endpoints behave as documented; each phase should start with a short API contract check against swagger.
