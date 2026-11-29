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
| Auth & account | 8 | 3 | 0 | 5 | Low |
| Discovery & search | 14 | 2 | 1 | 11 | Low |
| Pets & adoption | 8 | 2 | 1 | 5 | Low |
| Pet matching | 8 | 1 | 0 | 7 | Very low |
| Bookings | 9 | 3 | 1 | 5 | Medium |
| Reviews / ratings / likes / favourites / comments | 5 | 0 | 0 | 5 | None |
| Lost & Found | 12 | 6 | 2 | 4 | High |
| Zeals (posts / reels feed) | 3 | 0 | 0 | 3 | None |
| Chat (WebSocket) | 4 | 0 | 1 | 3 | None |
| Notifications | 8 | 1 | 0 | 7 | Very low |
| Provider self-service | 9 | 0 | 0 | 9 | None |
| Content & reference data | 3 | 2 | 0 | 1 | High |
| Admin panel | 17 | 4 | 2 | 11 | Low |
| **Total** | **108** | **24** | **8** | **76** | **≈22% full, ≈30% incl. partial** |

---

## 2. Detailed matrix by domain

### 2.1 Auth & account
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Sign in (Firebase: Google/Facebook/phone/email) | Firebase + `GET /loggedInUser`, `POST /user` | ✅ | |
| Admin sign in (Cognito) | `POST /auth/signIn` | ✅ | |
| Browser device registration | `PUT /userOperations/updateDeviceDetails` | ✅ | |
| Edit my profile (name, about, photo, location) | `PUT /user` | ❌ | Profile modal is read-only. |
| My addresses | `GET/POST/PUT/DELETE /addresses` | ❌ | **Important:** `lost_pet_alert` push targets users by address city/state — web users without an address never get alerts. |
| Delete my account | `DELETE /user` (full cascade) / IDP `deleteAccount` | ❌ | Needed for privacy compliance. |
| Unregister device on logout | `/userOperations/unregisterDevice` | ❌ | Logged-out browsers keep receiving pushes. |
| Report a user | `POST /reportUser` | ❌ | Trust & safety. |
| Cognito sign-up / forgot / change password | `/auth/*` IDP ops | ⛔ | Public web uses Firebase; Cognito only for admins (forgot-password for admins is a nice-to-have). |

### 2.2 Discovery & search
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Vet directory | `GET /web/vets` | ✅ | |
| Creche directory | `GET /web/creches` | ✅ | |
| Service providers directory (grooming van, dog walker, dog trainer…) | `GET /services`, `/web/services` | ❌ | Backend has whole service-provider category; web shows none publicly. |
| NGO directory | `GET /ngo` | ❌ | Admin-only today. |
| Activists directory | `GET /activists` | ❌ | |
| Pet-friendly places directory (map/near me) | `GET /places`, `GET /places/{uid}` | ❌ | Admin-only today. |
| Marketplace shops | `GET /market` (+ inline catalog) | ❌ | Web marketplace is a static "Opening Soon" page. |
| Full-text provider search (fuzzy, typo-tolerant) | `GET /userOperations/searchProviders` | ⚠️ | Web uses list `search` param instead of the FTS engine. |
| Pet search | `/userOperations/searchPets` | ❌ | Basis for adoption browse. |
| Lost & Found full-text search (geo-ranked) | `/userOperations/searchLostAndFound` | ❌ | Web filters client-side on one page. |
| Places search | `/userOperations/searchPlaces` | ❌ | |
| Product search | `/userOperations/searchMarketCatalog` | ❌ | |
| "Shops that carry X" | `/userOperations/searchMarketByItems` | ❌ | |
| Personalized home feed (recent / frequent / recommended) | `GET /home` | ❌ | Web home is static marketing. |

### 2.3 Pets & adoption
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| List / view / create / edit my pets | `/pets` CRUD | ✅ | |
| AI breed detection | `PUT /aiOperations/petDetection` | ⚠️ | Wired, but **backend returns a hard-coded "pug" sample** (OpenAI call commented out). |
| Delete pet | `DELETE /pets/{uid}` | ❌ | |
| Toggle matching discovery | `PUT /match/enable` / `disable` | ❌ | Field displayed only. |
| Mark available for adoption | `PUT /pets/{uid}` | ✅ | |
| Request to adopt a pet | `/manageAdoption/create` | ❌ | Backend flow complete with notifications. |
| Adoption requests I sent / received | `/manageAdoption/list?role=requested\|received` | ❌ | |
| Accept / reject / withdraw adoption request | `/manageAdoption/updateStatus` | ❌ | |

### 2.4 Pet matching
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Discover pets | `GET /match/find` | ✅ | No filter UI (API supports petType/gender/breed/age/weight). |
| Send match request (♥) | `POST /match/sendRequest` | ❌ | Heart button only advances the carousel. |
| Not interested (✕) | `/match/noMatch` | ❌ | Cross button only advances. |
| Accept / reject / cancel request | `/match/acceptRequest`, `rejectRequest`, `cancelRequest` | ❌ | |
| Requests sent / received / matches | `/match/sent`, `/match/received`, `/match/matches` | ❌ | |
| Block / unblock pet | `/match/block`, `/match/unblock` | ❌ | |
| Comments on a match | `/match/updateComments` | ❌ | Backend has a known bug in this path (`matching-service.js:543`). |
| Choose which of my pets is matching | `fromPet` param | ❌ | Needed for multi-pet owners. |

### 2.5 Bookings
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Book creche | `POST /bookings/creches` | ✅ | |
| Book vet | `POST /bookings/vets` | ⚠️ | Blocked for free vets. |
| Book services (grooming van / walker / trainer) | `POST /bookings/{serviceType}` | ❌ | Depends on services directory. |
| My bookings | `GET /bookings` | ✅ | |
| Edit / reschedule my booking | `PUT /bookings/{type}/{uid}` | ❌ | Backend notifies provider (`booking_updated`). |
| Cancel my booking | `PUT /bookings/...` | ❌ | Status changes via `updateStatus` are provider/admin only — user cancel needs backend confirmation of allowed path. |
| Provider: incoming bookings | `GET /bookings?serviceOwner=me` | ❌ | See 2.11. |
| Provider: confirm / reject / complete | `PUT /manageBookings/updateStatus` | ❌ | Allowed for service owner. |
| Admin: all bookings + status | `GET /bookings`, `updateStatus` | ✅ | |

### 2.6 Social interactions (reviews, ratings, likes, favourites, comments)
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Ratings on vets/creches/services/places/NGOs/pets | `/ratings/{type}/{uid}` | ❌ | Web only displays `summary.rating`. |
| Reviews | `/reviews/{type}/{uid}` | ❌ | Responses include reviewer user info. |
| Favourites + "My favourites" | `/favourites/{type}/{uid}` | ❌ | |
| Likes | `/likes/{type}/{uid}` | ❌ | Needed for zeals feed. |
| Comments | `/comments/{type}/{uid}` | ❌ | Needed for zeals feed. |

### 2.7 Lost & Found
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| List / filter reports | `GET /lostAndFound` | ✅ | |
| Report lost / found pet | `POST /lostAndFound` | ✅ | |
| Report detail | `GET /lostAndFound/{uid}` | ⚠️ | Web scans page 1 of the list instead of fetching by id → breaks beyond page 1. |
| Edit / close my report | `PUT /lostAndFound/{uid}` | ❌ | |
| Delete my report | `DELETE /lostAndFound/{uid}` | ❌ | |
| Sightings: add / list | `POST/GET /reports/{id}/sightings` | ✅ | |
| Mark reunited | `PATCH /lostAndFound/{uid}/reunited` | ✅ | |
| Claim found pet ("might be mine") | `POST /claim-requests` | ✅ | |
| Claims received + accept/reject | `GET /claim-requests/received`, `PATCH /claim-requests/{id}` | ✅ | |
| Claims I sent (status tracking) | `GET /claim-requests/sent` | ❌ | Claimant can't see whether finder accepted. |
| Full-text, geo-ranked search | `/userOperations/searchLostAndFound` | ❌ | |
| Lost-pet alert / sighting / claim push → open the right page | FCM templates | ⚠️ | Push arrives; no click-through routing in the service worker. |

### 2.8 Zeals — community posts & reels
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Image posts | `/staticZeal` CRUD | ❌ | "Post about your pet" placeholder maps here. |
| Video reels (HLS) | `/videoZeal` CRUD | ❌ | Needs HLS playback in browser. |
| Feed | `GET /zeals/find` | ❌ | Backend bugs #21/#22 in `zeals-service.js` (pagination, false error status) must be fixed first. |

### 2.9 Chat
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Real-time 1:1 chat (text, image, reply, edit, delete) | milo-chat WebSocket | ❌ | WebSocket endpoint URL not in web config. |
| Chat partners (eligible / existing) | `/userOperations/eligibleChatPartners`, `existingChatPartners` | ❌ | Eligible = match partners + booking partners. |
| Block / unblock in chat | WS `block` / `unblock` | ❌ | |
| L&F match room | WS `initiateChat` | ⚠️ | Page is a stub. |

### 2.10 Notifications
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Register browser for push | `updateDeviceDetails` | ✅ | |
| Notification inbox (bell) | `/notifications/inbox` | ❌ | Paginated, category filter, unread-only. |
| Unread badge | `/notifications/unreadCount` | ❌ | |
| Mark read / mark all read / delete | `/notifications/markRead`, `markAllRead`, `delete` | ❌ | |
| Foreground toast for live pushes | FCM `onMessage` | ❌ | Handler is a no-op. |
| Click-through deep links | template `page` + params | ❌ | SW `notificationclick` not handled. |
| Unregister on logout | `/notifications/unregisterDevice` | ❌ | |
| Admin broadcast (templates, audiences) | `POST /notifications/trigger` | ❌ | Admin panel. |

### 2.11 Provider self-service (vets, creches, NGOs, service providers, shops, places)
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Register as vet / creche / NGO / service / activist | `POST /vets`, `/creches`, `/ngo`, `/services`, `/activists` | ❌ | Web has no "list your business" flow. |
| Prefill from Google Maps | `/userOperations/searchGooglePlaces`, `googlePlaceDetails` | ❌ | Backend ready; dedupe by `googlePlaceId`. |
| Edit / delete my listing | `PUT/DELETE /{type}/{uid}` | ❌ | Every edit resets `verified=false` (admin re-verify). |
| Incoming bookings + status | `GET /bookings`, `updateStatus` | ❌ | Legacy bookings without `serviceOwner` won't appear until backfilled. |
| Submit a pet-friendly place | `POST /managePlaces/create` | ❌ | Lands in PENDING_REVIEW. |
| My places | `GET /managePlaces/list` | ❌ | |
| Create / manage my shop | `/market` CRUD | ❌ | |
| Manage shop catalog (products, stock, photos) | `/manageMarketCatalog/{action}` | ❌ | |
| Listing reviews & ratings | metadata routes | ❌ | |

### 2.12 Content & reference data
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Blogs (public + admin CMS) | `/web/blogs`, `/blogs` | ✅ | |
| Events (public + admin CMS) | `/web/events`, `/events` | ✅ | |
| AI image upload helper | `/commonOperations/uploadFile` | ⛔ | Web uploads directly to Firebase/S3 — fine. |
| Location lookup (country/state/city) | `GET /lookup/{country\|state\|city}` | ❌ | Web hard-codes an Indian city list. |
| Pet / breed lookup | `GET /lookup/pets\|petBreeds` | ⛔ | **Broken in backend** (copy-paste of zeals). Fix backend first. |

### 2.13 Admin panel
| Capability | Backend API | Web | Notes |
|---|---|---|---|
| Verify vets / creches / NGOs / services / users | `PUT /admin/verify/{type}` | ✅ | |
| Edit vets / creches / NGOs / services | `PUT /{type}/{uid}` | ⚠️ | Auto-approves undecided photos; vets/creches tables capped at 20. |
| Places moderation (approve / edit / close) | `/managePlaces/*` | ✅ | Pending-review queue filter not surfaced as its own view. |
| User management (verify, delete) | `/user`, `/cognitoAdminOperations/*` | ⚠️ | Disable / enable / global sign-out broken (no token). |
| Bookings oversight + status | `/bookings`, `updateStatus` | ✅ | |
| Blogs / events CMS | `/blogs`, `/events` | ✅ | |
| Verify activists | `PUT /admin/verify/activists` | ❌ | No activists table. |
| Shops + catalog oversight | `/market`, `/manageMarketCatalog` | ❌ | |
| Zeal moderation (approve / reject / block / remove, with audit trail) | `/supervisorOperations/{entity}/{action}` | ❌ | |
| Reported users queue | `GET/PUT/DELETE /reportUser` | ❌ | |
| Lost & Found moderation (view all, remove spam) | `/lostAndFound` | ❌ | |
| Adoption & claim oversight | `/manageAdoption/list`, `/claim-requests` | ❌ | |
| Notification broadcast console | `POST /notifications/trigger` | ❌ | |
| Run booking reminders manually | `/notifications/runBookingReminders` | ❌ | Low priority. |
| Support impersonation (sandbox mode) | headers `enable-sandbox-mode`, `sandbox-username` | ❌ | Powerful — gate behind confirm + audit. |
| Booking verification | `PUT /admin/verify/bookings` | ❌ | Low priority. |
| Dashboard metrics | — | ❌ | **No backend analytics endpoint** — needs new backend API. |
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

---

## 4. Backend issues that affect the web roadmap
| Issue | Impact on web | Owner |
|---|---|---|
| AI pet detection returns hard-coded "pug" (OpenAI call disabled) | Add-pet and L&F AI prefill show wrong breed | Backend |
| `search_index` sync jobs not scheduled | All new search features return empty / stale | Backend ops |
| `lookup/pets` & `lookup/petBreeds` broken | Can't offer breed dropdowns from API | Backend |
| Zeals `find` pagination + false error status (#21, #22) | Blocks Phase 4 feed | Backend |
| `match/updateComments` crash (#14) | Blocks match comments | Backend |
| Notification send endpoints (`sendMsg*`) have no admin gate | Never call them from web; use `trigger` (admin) | Backend (security) |
| `PLACES_PUBLIC_STATUSES` includes PENDING_REVIEW | Unmoderated venues visible on public directory | Product decision |
| Legacy bookings missing `serviceOwner` | Provider inbox incomplete | Backend data backfill |
| `/cognitoAdminOperations/*` routed to milo-api (no handler); milo-auth expects `/idpAdminOperations/*` (no route) | Admin Disable / Enable / Global sign-out / Delete user fail for every client | Backend / API Gateway |
| ~~Dev API authorizer returns HTTP 500 for valid Cognito tokens~~ ✅ fixed 2026-11-29 by redeploying milo-auth | — | — |
| No analytics/metrics endpoint | Admin dashboard stays empty | Backend |
| User cancel of own booking — allowed path unclear (`updateStatus` is owner/admin) | Needs confirmation before building cancel | Backend |

---

## 5. Recommended order & totals
1. **Phase 0** (1 wk) — stability, shared API client.
2. **Phase 1** (3 wk) — matching, notifications, profile/addresses, L&F completion: biggest user value for least effort, zero backend work.
3. **Phase 2** (4 wk) — reviews/ratings, places, services, adoption, search (needs sync job scheduled).
4. **Phase 3** (4–5 wk) — provider portal + marketplace.
5. **Phase 4** (5–6 wk) — zeals, chat, home feed (backend fixes first).
6. **Phase 5** (3–4 wk) — admin completeness (runs in parallel with 3/4 if a second developer is available).

Total ≈ **20–23 weeks** for one frontend developer; ≈ 12–14 weeks with two (admin track parallel). Estimates are rough and assume backend endpoints behave as documented; each phase should start with a short API contract check against swagger.
