# PROJECT_CONTEXT — milo-web

Web frontend for milo-base: public site (milo.social) + `/dashboard` admin panel in ONE CRA bundle.
Deployed on AWS Amplify Hosting. Full file-by-file analysis done 2026-11-28.

Feature inventory with status per feature: see `FEATURES.md` (keep it updated when features change).
Backend-vs-web gap analysis + phased roadmap: see `FEATURE_GAP_PLAN.md` (Phase 0 → 5).

## Stack (actual, not aspirational)
- CRA (`react-scripts` 5, Webpack), React 18.2, react-router-dom 6.11 (`BrowserRouter`, route arrays in `src/routes.js`).
- Language: ~95% JS/JSX. TS present (`strict`, `allowJs`) but only ~10 `.ts/.tsx` files. New TS files must not use `any`.
- Styling: styled-components 5 — one `styledComponent.js` per folder, nested class selectors inside a single wrapper.
  Global CSS: `src/theme/css-variables.css`, `src/theme/styles.css` (global SVG float animation — opt out with `.no-animate`).
- Admin UI: CoreUI 4 + `@inovua/reactdatagrid-community`; SCSS in `src/Panel/scss`; Redux holds only `sidebarShow`/`sidebarUnfoldable`.
- Icons: MUI icons + FontAwesome. Toasts: react-toastify (container in `App.tsx`). Loaders: react-spinners `FadeLoader`.
- Rich text: Quill 1.3 (editor in `PortalView`, read-only react-quill in `BlogView`). draft-js / react-draft-wysiwyg installed but UNUSED.
- Cloud: aws-amplify v5 (Cognito + S3 `Storage` via federatedSignIn with idToken), firebase v10 (auth, storage, messaging; firestore init unused).
- No tests. No CI config in repo.

## Environment
- `REACT_APP_FIREBASE_API_KEY`, `REACT_APP_FIREBASE_APP_ID` — REQUIRED (`src/firebase.js` throws at import).
- `REACT_APP_FIREBASE_VAPID_KEY` — optional; without it browser push registration is skipped.
- `REACT_APP_CLOUDFRONT_URL` — optional; default `https://dxs4knkzcnr3x.cloudfront.net`.
- API base: `src/utils/Constants/Url.js` → prod API GW when `NODE_ENV=production`, else dev API GW. `/v1` is part of BaseUrl.
- Hardcoded (not env): Cognito pool/client IDs (`App.tsx`), S3 bucket `milo-s3-bucket-25` (3 files), reCAPTCHA site key, FCM SW config.

## Layout map
- `src/pages/<Page>/` — public pages (`index.ts` re-export + component + styledComponent).
- `src/components/<Comp>/` — shared public components (Navbar, Footer, LoginModal, cards, detail modals, SEO, SearchBox).
- `src/Panel/` — admin: `components/` (CoreUI shell), `pages/` (MasterTable, DetailPage + DetailComponents/*, bookings, ManageUser), `_nav.js` (role-based nav).
- `src/utils/Functions/<Domain>/<callName>.js` — ONE FILE PER API CALL (axios). This is the API layer.
- `src/utils/Constants/`, `src/utils/hooks/useLocation.js`, `src/contexts/AuthContext.jsx`.
- Matching: `src/pages/Match-Making/` (`MatchMaking.jsx` discover, `MatchRequests.jsx` requests); API in `utils/Functions/Match/matchApi.js`.
- Login-gated public pages use `utils/hooks/useRequireLogin` (redirects signed-out users to /home).

## Auth model (two systems — know which one a screen uses)
- Public: Firebase Auth (Google/Facebook/phone OTP/email) in `LoginModal` → `syncMiloProfileAfterFirebaseAuth`
  (GET `/loggedInUser`, POST `/user` when `userName === "Guest"`) → localStorage `idToken`, `username`, `role`, `token=1`.
- Admin `/login`: Cognito via POST `/auth/signIn` (`_Login`) → same localStorage keys.
- `/dashboard` guard = `ProtectedRoute` reading localStorage `token===1`, THEN (since 2026-12-02) `DashBoardPage` checks the
  role from `/loggedInUser`: admin → full nav, agent → pet-services nav, others → notice. Backend must still enforce.
- Token for calls: single `getAuthToken()` in `utils/Functions/Authentication/getAuthToken.js` — stored Cognito token
  when the session is an admin (Cognito `iss`), else fresh Firebase ID token, else stored token. Injected automatically by
  `apiClient`. Not-yet-migrated utils (blogs, ngo, services, places, admin bookings, user lists) still read
  `localStorage.idToken` directly — migrate them to `apiClient` when touched.
- Logout: `AuthContext.signOut` signs out Firebase + Cognito and resets localStorage (`idToken="0"`, `username="none"`).

## Conventions to follow (co-developer rules)
- New API call → new file in `src/utils/Functions/<Domain>/` using `apiClient` from `utils/Functions/Api/apiClient.js`
  (relative paths, token added by interceptor; per-request `skipAuth: true` for public `/web/*`, `optionalAuth: true` when
  signed-out calls are allowed). Unwrap with `unwrapRecord` / `unwrapList` / `unwrapFirst`; errors via `apiErrorMessage`.
- Backend validation errors may arrive as HTTP 200 + `{ status: "error" }` — call `assertOk(response)` on writes.
- Backend scoping gotcha (verified live 2026-11-29): a signed-in generic GET WITHOUT `useQueryFilter=true` returns ONLY the
  caller's own records; WITH it returns everyone's EXCEPT the caller's own. Browse lists → `useQueryFilter=true`;
  admin "all records" tables → `fetchEntireCollection(path)` (merges both). By-id GETs are unaffected.
- Entity ids: API responses strip Mongo `_id`; `uid` is the id for every by-id route (`/lostAndFound/{uid}`, sightings `reportId`).
- Public reads → `/web/*` endpoints (no token). Admin lists → authenticated endpoints with real pagination, never the public `/web` lists.
- `serviceType` / booking types = backend DB table names: `vets`, `creches`, `ngo`, `services`, `places`.
- Media: render with `resolveS3UrlForDisplay` (rewrites raw S3 → CloudFront); fallback signed URL via `tryGetSignedPublicUrl`.
- Uploads: pet/L&F photos → Firebase Storage (`uploadPetImageToFirebase`); blog/admin images → S3 via `uploadImage`.
- Feedback → `toast` (not `alert`) in new code; login-gated actions open `LoginModal` (pattern: `onLoginRequired`).
- Page shell: Navbar wrapper + banner + SVG wave (`data-name="Layer 1"`) + content + Footer. Reuse it.
- Lost & Found: always go through `lostFoundUtils` normalizers (`normalizeLostFoundRecord`, `getLostFoundStableId`,
  `getSightingsApiReportId`); backend shapes vary (camel/snake, `_id` vs `uid`, `_loc`).
- When a milo-base API changes: update the matching caller in `src/utils/Functions/*` and the swagger in milo-base.
  `milo-web/milo-swagger.json` is a STALE copy — do not treat as source of truth.

## Architecture direction (target, apply incrementally — don't big-bang)
- Single axios instance (`apiClient`) with request interceptor injecting `getAuthToken()` and response interceptor
  normalizing `{response:{record}}` + `status:"error"` + 401 handling. Migrate utils to it as they are touched.
- One shared `getAuthToken`; delete per-file copies when touching those files.
- Admin route guard should verify role from `/loggedInUser`, not localStorage flags.
- Fetch-by-id endpoints instead of list-scan (L&F detail/sighting/claim pages).
- Move hardcoded infra IDs (Cognito, bucket, reCAPTCHA) to env.
- DECISION 2026-11-28: stay on the current React + CRA stack. No Vite migration, no new frameworks or libraries
  (e.g. TanStack Query) unless the user explicitly revisits it. Improvements happen within the existing stack.

## Phase 0 — done 2026-11-29 (see FEATURE_GAP_PLAN.md)
- Shared `apiClient` + single `getAuthToken`; 6 duplicated waitForAuth/getAuthToken copies removed.
- Admin disable/enable/global-sign-out fixed (token header; disable/enable body `{username}`; sign-out is GET `?username=`).
- events.js token per call; admin vets/creches tables + detail use authenticated `useQueryFilter` / `/{type}/{uid}`.
- Creche booking type `creches`; admin Save no longer auto-approves undecided photos.
- L&F: browse always `useQueryFilter=true` (signed-in users previously saw only their own reports); detail/sighting/
  sighting-detail fetch `GET /lostAndFound/{uid}`; claim modal uses `fetchMyLostAndFoundReports`; pager shows Page 1.
- Pet create/update no longer send a hard-coded address (backend defaults to owner profile location).
- Free vet booking allowed; sighting `seenAt` default uses local time; admin header avatar via `/loggedInUser`.
- Removed dead jQuery/Bootstrap script tags, `interceptor.js`, `checkVerification.js`, `Pets/getAuthToken.js`.
- Verified: dev build compiles, eslint clean on touched files, public pages render with no console exceptions (CDP check).
- Live-verified 2026-11-29 with a public (Firebase) user token, read-only: L&F browse now returns all users' reports
  (old call returned only the caller's 1); `GET /lostAndFound/{uid}` + detail page work for other users' reports incl. page 2;
  "my reports" stays scoped; admin vets list 14/14 incl. caller's own; `/vets/{uid}`, `/creches/{uid}` work.
- "verify changes" run 2026-11-29: 20/20 throwaway Jest tests (auth token selection, apiClient modes/helpers, caller
  request shapes, merges) + live test-DB writes: pet create (location = owner profile, no hard-coded address) / update /
  delete; ₹0 vet booking accepted; sighting on own report; admin panel renders (admin nav, creches link, vets/creches
  tables incl. unverified, avatar) with no exceptions. Fixes from the review: L&F browse now merges the user's OWN reports
  on page 0 (`fetchLostAndFoundBrowse`, parallel) — `useQueryFilter=true` alone hid them; getAuthToken listener hardening.
  NOT verified: admin flows with a Cognito token (dev authorizer returns 500 — see Known defects).
  Test data left in test DB: one ₹0 vet booking, one sighting on the tester's own L&F report.

## Known defects (open)
- ✅ RESOLVED 2026-11-29 (milo-auth redeployed from repo): admin Cognito login works on dev; admin panel + admin
  API verified live (role=admin, vets 14/14, creches 10/10, creches bookings 16 vs creche 0, events create/edit/delete,
  booking status change, manage-user, no alerts/exceptions). History of the issue kept below for reference.
- (was) **BACKEND/INFRA — Cognito tokens fail on the dev API (deployed authorizer ≠ repo code):** requests with a valid
  Cognito admin ID token get `HTTP 500 {"message":null}`, `x-amzn-ErrorType: AuthorizerConfigurationException`
  (Firebase tokens pass; garbage tokens get a clean 403). Diagnosed 2026-11-29: token verifies locally with
  aws-jwt-verify; `milo_auth_keys` type 7 has correct USER_POOL_ID + CLIENT_ID; the REPO's milo-auth handler, run
  locally against the same DB, returns a valid Allow policy for that token. Every failure path in the repo code returns
  a Deny (403), so a 500 means the deployed authorizer Lambda is a different build/config.
  ROOT CAUSE CONFIRMED (CloudWatch + deployed code, 2026-11-29): deployed `milo-auth` ($LATEST, last modified
  2026-01-04) logs "Token is valid" then returns `context = <all token claims>` (only `firebase` deleted). Cognito ID
  tokens carry `amr: ["pwd"]` (array) → API Gateway rejects non-primitive context → AuthorizerConfigurationException.
  Repo code sends no context → works. Fix = redeploy milo-auth from repo (no code change needed).
  Admin panel logins via `/login` get no data on dev until then.
- **SECURITY:** app AWS credentials in `milo_auth_keys` (type 6) are the AWS ROOT account; deployed milo-auth bundle
  includes `db/dummy-data/milo_auth_keys.json`. Replace with least-privilege IAM, rotate root keys.
  Build scripts fixed 2026-11-29 (milo-base Auth/Chat/Jobs .bat, API .bat/.sh): bundles now ship only `db/LocalCache.js`;
  already-deployed Lambdas/EC2 bundles still contain the old db folder until rebuilt + redeployed.
- **Admin user ops (Disable/Enable/Global sign-out/Delete):** CODE DONE 2026-11-29, needs GATEWAY CHANGE + deploys.
  milo-auth now serves `/cognitoAdminOperations/*` (alias of idpAdminOperations), resolves claims from the header token
  only when the gateway authorizer verified the request (`principalId` must equal token `sub`), returns validation errors
  as `status:"error"`, tolerates null query strings. Shared `extractAuthTokenFromHeaders`/`getHeaderValue` moved to
  milo-commons common-util (milo-api uses it too). Verified locally via the real milo-auth handler (routed+admin OK,
  forged/no-authorizer rejected). REMAINING (user): point API Gateway `/cognitoAdminOperations/{action}` ANY integration
  at the `milo-auth` Lambda (keep authorizer `milo-api-gateway-authorizer`), deploy stage; deploy milo-auth + milo-api.
- **Terms page is empty** — needs real legal text from the business (not fabricated).
- **AWS root credentials** in `milo_auth_keys` — rotate + replace with least-privilege IAM (account action).
- ✅ FIXED IN CODE 2026-11-30 (needs milo-api + milo-auth deploy): milo-api now trusts the header token only when it
  matches the authorizer principal (`resolveVerifiedClaims`, shared with milo-auth). Consequence for web: a token sent
  to a public `/web/*` route is ignored (caller = guest) — use authenticated routes when identity matters.

### Fixed 2026-11-29 (known-issues pass, verified: 6/6 throwaway Jest + live dev checks)
- L&F pages redirect signed-out users to /home via shared `utils/hooks/useRequireLogin` (no more "Network Error").
- Admin NGO / services / users tables use `fetchEntireCollection` (users keyed by userName) → include admin's own (users 49 vs 48).
- Testimonial: local MUI icons + factual Milo copy (removed dogtopia hotlinks, unverifiable claims, invented quotes);
  Privacy Policy host → https://milo.social.
- Dead code removed: useEditMode, Card, /register stub + route, fetchImage, ImageExtracter, currentYear, convetToHTML,
  LostFoundSwipeDeck/MovingStrip (only per-card sightings fetchers) → `LostFoundReportCard.jsx`.
- Blog list + admin blog list render immediately; thumbnails via `useBlogThumbnails` (≤4 concurrent).
- Lint: unused imports in AppHeader removed; wizard's unused `_uploadedImageUrl` state removed.

## Phase 1.1 — Pet matching actions, done 2026-11-30
- `matchApi.js` (one module for the `/match/*` family): find, sendRequest (♥), noMatch (✕), accept/reject/cancel,
  block/unblock, enable/disable discovery, received/sent lists. Writes go through `assertOk`.
- `/match-making`: "Matching as" pet selector, ♥/✕ call the backend and drop the card, no auto-slide, empty state → add pet.
- `/match-making/requests` (`MatchRequests.jsx`): tabs Received / Sent / Matches (accepted/confirmed/in-progress/completed
  from both lists); Accept + Decline on received INITIATED, Withdraw on sent INITIATED, Block (my pet blocks the other).
- API gotchas learned: the service layer renames `records` → `record` on match lists (read with `unwrapList`); empty list =
  `status:error "No records found"` + `record: []`; lists hide matches whose pets were deleted; `/match/matches` sets
  BOTH fromUserName and toUserName (OR) = same as received+sent; 30-day dedupe per pet pair applies to any status.
- Verified: 9/9 throwaway Jest (request shapes, error surfacing, `record` unwrapping + newest-first sort, page buttons per
  side/status, accept/withdraw/block calls, matches tab); live dev API cycle with 3 throwaway pets (disable→send refused,
  enable, find excludes own pets, send, duplicate refused, sent/received embed pets+users, accept, reject, cancel,
  noMatch, block/unblock), pets deleted after, lists back to baseline; signed-out redirect for both pages; eslint 0 errors.
- Backend defects found during verification — FIXED IN CODE 2026-11-30, NEEDS milo-api DEPLOY (milo-commons ships with it):
  1. Status-transition guard: `PET_MATCH_STATUS_TRANSITIONS` (db-constants) enforced in `updateMatchingRequestStatus`;
     REJECTED/CANCELED/EXPIRED/COMPLETED are final; cancel still allowed after ACCEPTED/CONFIRMED/IN_PROGRESS.
  2. Self-match refused in `sendMatchingRequest` ("A pet can't send a match request to itself.").
  3. Readable uids (`<firstName>-<type>-<ddmmyyyyHHMMss>`, all non-UUID entities) and new userNames
     (`<firstName>-milo-...`) go through `ensureUniqueKey` (common-db-operations): a taken key gets a `-<random>` suffix.
     A failed generic insert no longer echoes the unsaved record. Web `createPet` now `assertOk`s.
  Tests: milo-api `test/matching/match-guards.test.js` (11) — full suite 157/157. Swagger descriptions updated.

## Phase 1.2 — Notification centre, done + live-verified 2026-11-30
- `utils/Functions/Notifications/notificationsApi.js`: inbox / unreadCount / markRead / markAllRead / delete /
  unregisterDevice — ALL `POST /notifications/{action}` with params in the body (gateway route exposes POST only).
  Inbox `pageNo` is zero-based, `pageSize` ≤ 50; replies carry `unreadCount` → push it into the badge.
- `notificationRoutes.js` = the ONE deep-link map (`initialPageName` + `parameterData`, same keys in inbox items and
  FCM data) → web route. Add a row there when a new web page can open a notification type.
- `contexts/NotificationsContext.jsx` (inside Router): unread badge state; refresh on sign-in, tab visible, 2-min poll,
  foreground push (window event `milo:foreground-notification` emitted by `browserFcmRegistration`) → clickable toast.
- Navbar `NotificationBell` (desktop + mobile drawer); `/notifications` page; `/notifications/open?d=` landing route
  for SW clicks (marks read once, replaces itself with the target).
- `public/firebase-messaging-sw.js`: `notificationclick` registered BEFORE the Firebase scripts (stops the SDK opening
  the Flutter `click_action` as a URL); no longer double-shows pushes that carry a `notification` block.
- Logout (`AuthContext.signOut`) unregisters this browser first (best-effort), clears the stored FCM token, deletes it.
- `/match-making/requests?tab=matches` opens the Matches tab (deep-link target).
- Verified: 27/27 throwaway Jest (request shapes, unwrapping, route map incl. junk input, inbox UI: render/relative time/
  open+markRead/no-op for non-web pages/filters/load more dedupe/delete/mark all read, foreground toast click, open-route
  once-only, logout unregister incl. API failure); signed-out redirects + public pages without bell, 0 exceptions;
  eslint clean. Live dev API cycle (admin token): trigger 2 notifications to self (updates + alerts w/ deep link) →
  inbox shape `{record, unreadCount, paginationInfo.hasMore}` + item keys exactly as the web expects (id === notificationId,
  ISO createdAt, parameterData JSON string), category+unreadOnly filter, bad category → clean error, page 1 no overlap,
  markRead (+ unknown id error), markAllRead by category, delete ×2 → back to 0 unread, unregisterDevice unknown → removed 0.
  NOT verified: a real browser push click (needs a signed-in browser that granted notification permission).

## SECURITY — privilege escalation via profile write (found during 1.3 research, fixed in code 2026-11-30, NEEDS DEPLOY)
- `isAdminUser(currentUser)` / `isAgentUser` read `customRole` from the STORED user record (by design: ops set it in the
  DB). The generic converter `_convertUItoDBObject` did not strip it, so any signed-in user could `PUT /user`
  `{"customRole":"admin"}` (or set it on `POST /user`) and pass every `isAdminUser(currentUser)` check.
- Fix (milo-api `milo-helper.js`): `CLIENT_FORBIDDEN_AUTH_FIELDS` (`customRole`, `role`, `custom:role`) stripped on every
  generic add/update. Test `milo-api/test/security/auth-fields.test.js` (5); full suite 164/164.
- USER ACTION: deploy milo-api; audit existing user records for `customRole` values ops didn't set
  (e.g. `db.milo_user.find({customRole: {$exists: true}}, {userName:1, customRole:1})`) — prior abuse would persist.
- Web profile edit (1.3) must never send role fields (it only sends the editable profile fields).

## Phase 1.3 — Profile edit + addresses, done + live-verified 2026-11-30
- `/profile` (Navbar "My Profile" now links here; the read-only modal + its styles were removed).
- `utils/Functions/Users/profileApi.js`: `PUT /user` with a WHITELIST (`EDITABLE_PROFILE_FIELDS`: firstName, lastName,
  mobile, about, location); `cleanLocation` keeps address/city/state/zip/country + numeric lat/long only when both are valid
  (backend builds the `_loc` geo index from location.lat/long on PUT). Email shown read-only; photo upload not yet.
- `utils/Functions/Addresses/addressesApi.js`: addresses are keyed by `name` per user (backend sets owner from session):
  `GET /addresses`, `POST {name, location}`, `PUT /addresses/{name} {location}` (name never sent — rename = delete+add),
  `DELETE /addresses/{name}`; duplicate name → `status:error "Entity : addresses already exists"`.
- `pages/Profile/`: `profileValidation.js` (pure), `LocationFields.jsx` (shared; "Use my current location" asks only on
  click via `Others/getCurrentCoordinates.js`), `AddressesSection.jsx` (Home/Work/Other presets, add/edit/delete+confirm).
- Verified: 11/11 throwaway Jest (whitelist strips customRole/role/verified/ids, location cleaning, validation, encoded
  address names, form dirty/discard/validation/save, address add/duplicate/edit/delete, geolocation ok/denied); live dev
  API (profile edit incl. numeric lat/long + partial body + restore original; address add / duplicate refused / edit /
  unknown errors / delete → count back to baseline); signed-out /profile → /home; public pages 0 exceptions; eslint clean.

## Phase 1.4 — Lost & Found completion, done + live-verified 2026-11-30
- Owner actions on the details page: Edit report (modal `LostFoundEditReportModal`; whitelist
  `EDITABLE_REPORT_FIELDS` via `buildReportUpdatePayload`, keeps original lat/long), Close report (FOUND reports:
  `PUT {status:"RESOLVED"}` → backend sets resolvedAt; LOST reports keep "Mark as reunited"), Delete report (confirm).
  RESOLVED shows as "Closed: …" and is hidden from the browse grid.
- Search: `searchLostAndFoundReports` (`GET /userOperations/searchLostAndFound`, ≥2 chars, hits under `results`, mapped to
  the card shape with `_fromSearch`). The browse page merges page rows + server hits (`lostFoundSearch.mergeSearchResults`)
  because the search index lags (newest report not indexed on dev — sync jobs not scheduled).
- Claims hub `/lost-found/match-requests`: tabs "On pets I found" / "Claims I sent" (read-only; only the finder can change
  a claim). Claim status normalizer now keeps CANCELLED (was mapped to PENDING → actionable buttons on withdrawn claims).
- GATEWAY GAP: `GET /claim-requests/sent` → 403 "Missing Authentication Token" on dev (route not in API Gateway; backend
  handler exists). The web shows "coming soon" (`ClaimsSentUnavailableError`) until the route is added + stage deployed.
- Verified: 11/11 throwaway Jest; live dev API (create FOUND → edit → status stays FOUND → close → RESOLVED + resolvedAt →
  delete → gone); signed-out L&F routes → /home; eslint clean.

## Phase 1.5 — Pet management, done + live-verified 2026-11-30
- `utils/Functions/Pets/petsApi.js` (replaces deleted `updatePetRecord.js`): `updatePetDetails` (whitelist
  `EDITABLE_PET_FIELDS`, assertOk), `deletePet`, `isPetOwner(pet)` (pet.userName vs stored username).
- BUG FIXED: the pet profile Save spread the whole record (uid/userName) → backend always answered
  `status:error "Primary key shouldn't be part of request body"` (HTTP 200) and the page navigated as if saved —
  pet edits and "available for adoption" never persisted from web. Errors are now shown.
- Pet profile: edit controls only for the owner (was: anyone opening /pet/:id without readOnly state); "Show in matching"
  toggle (`matchApi.setMatchingDiscovery`; a "same preference" reply re-reads the pet); "Delete pet" with confirm.
- Verified: 7/7 throwaway Jest; live dev API (old full-body save → error reproduced; whitelisted save → fields persisted,
  owner kept, adoption boolean; disable/enable discovery incl. same-preference error; delete → gone); eslint clean.

## Phase 1.6 — Delete my account, done 2026-11-30 (PHASE 1 COMPLETE)
- `/profile` danger zone (`DeleteAccountSection`): user types DELETE → `accountApi.deleteMyAccount()`:
  `DELETE /user` (backend deletes the user record + `deleteUserData` cascade: pets, reports, addresses, bookings,
  metadata, summaries, synopsis, matches) → Firebase `deleteUser(auth.currentUser)` best-effort (refused with
  `auth/requires-recent-login` when the sign-in is old — Milo data is already gone, so we just sign out) → signOut → /home.
- Verified: 5/5 throwaway Jest (order: backend first, Firebase only after success; recent-login refusal tolerated; typed
  confirmation gate; failure keeps the user signed in), eslint clean, route exists (no-token DELETE /user → 401).
  NOT live-executed: the only available token is the owner's real admin account. Test with a disposable account.

## Phase 2.1 — Reviews, ratings, favourites, done + live-verified 2026-11-30
- `utils/Functions/Metadata/metadataApi.js`: one review (1–5 `rating` + text) and one favourite per user per listing,
  keyed (serviceType, serviceUID, userName); PUT/DELETE act on the caller's own record. Reads: default GET = mine,
  `useQueryFilter=true` = everyone else's → `fetchListingReviews` merges both (latest per user). `summarizeRatings`
  computes the average (the embedded `summary.*` counts are stale on dev). `GET /favourites/{type}` (no uid) = my
  favourites of that type → `fetchMyFavourites`. `deleteMyMetadata` repeats DELETE until none is left (legacy duplicates).
- `components/EntityReviews` (reviews list + write/edit/delete mine + favourite toggle) in Vet + Creche detail modals.
  Signed-out users see a login prompt: metadata reads are behind the authorizer (no-token GET → 401).
- `/favourites` page (user menu "My Favourites"): favourites across vets/creches/ngo/services/places, details via
  authenticated `GET /{type}/{uid}` (≤4 concurrent), remove.
- BACKEND BUG FIXED (milo-api `service.js`, needs deploy): metadata duplicate check filtered on `uid` (metadata records
  have none) → every repeat like/favourite/review was inserted again (admin had 5 copies of one favourite on dev).
  Now filters the real unique key (serviceType, serviceUID, userName). Test `milo-api/test/security/metadata-duplicates.test.js`;
  harness `findRecord` now returns `recordNotFound:false` like mongo-helper + sub-record stubs. milo-api suite 171/171.
- Verified: 9/9 throwaway Jest; live dev (5 legacy duplicate favourites removed by the loop → 0; add → 1 → listed in
  /favourites/vets → remove → 0; review POST → PUT → mine/others split correct → DELETE → 0); UI signed-out checks; eslint.

## Phase 2.2 — Pet-friendly places directory, done + live-verified 2026-11-30
- `/places` (Services menu "Pet-friendly Places"): directory (`GET /places`, PUBLISHED + PENDING_REVIEW of every user),
  filters placeType / petPolicy / city, "Near me" (10 km via lat/long/radius), text search = directory page merged with
  `GET /userOperations/searchPlaces` (`results`; index lags). Card → `PlaceDetailModal` (pets policy + amenities, address,
  multi-line opening hours, contact object, http(s)-only website, Google Maps link, `EntityReviews` serviceType=places).
- `GET /places` needs a token on the dev gateway (401 signed-out, despite swagger "public") → page is login-gated.
- utils folder is LOWERCASE `src/utils/Functions/places/` (existing admin helpers live there). CRA enforces path case,
  Windows + Jest do not → ALWAYS confirm the dev build compiles in the verify step. Web label maps are
  `PLACE_TYPE_LABELS` / `PET_POLICY_LABELS` / `PET_AMENITY_LABELS` (admin `placeConstants` = code arrays).
- Verified: 4/4 throwaway Jest; live dev (2 venues; type filter; by id; search hit; near-me; review on a place added and
  removed); dev build compiles; signed-out /places → /home; eslint clean.

## Phase 2.3 + 2.4 — Service providers + NGO directories, done + live-verified 2026-11-30
- `/pet-services` (signed-in; gateway has no `/web/services`): `services/servicesApi.js` (`normalizeProvider` unifies
  walker/trainer and grooming-van layouts, drops id-only records), category/city/text filters, `ProviderDetailModal`
  (details, booking request, reviews). Booking = `POST /bookings/services` {serviceUID, bookingDate dd/mm/yyyy,
  bookingTime, noOfDays 1, expBillAmount 0, providerName, serviceCategory, notes} → CREATED, provider confirms;
  My Bookings names it "provider · category". Booking DELETE path is `/bookings/{serviceType}/{uid}`.
- `/ngos` (public, `GET /web/ngo` skipAuth): `ngo/ngoDirectoryApi.js`, animal/city/text filters, modal with
  services/animals/initiatives/contact/donate/adoption + reviews (login modal for signed-out users).
- Folders `utils/Functions/services` and `utils/Functions/ngo` are LOWERCASE (existing admin helpers).
- BACKEND PRIVACY FIX (milo-api, needs deploy): generic GET (and /web/*) returned service providers' bank details,
  government ID image/type, date of birth and ID-proof photos — and activists' `idProof` — to every signed-in user.
  `OWNER_ONLY_READ_FIELDS` (db-constants) + `redactOwnerOnlyFields` (milo-helper) strip them (and photos with
  isIdProof) for everyone but the owner and admins. Test `test/security/owner-only-fields.test.js`; suite 174/174.
- Verified: 5/5 throwaway Jest; live dev (12 listable providers; /web/ngo 3 NGOs without token; throwaway provider
  owned by the admin → booking request CREATED with extra fields kept, listed in My Bookings → booking + provider
  deleted); dev build compiles; signed-out /pet-services → /home, /ngos renders; eslint clean.

## Phase 2.5 — Adoption, done 2026-11-30 (requests blocked by a missing gateway route)
- `/adopt` (Services menu "Adopt a Pet"): other users' pets with `availableForAdoption` (`GET /pets?useQueryFilter=true
  &availableForAdoption=true`, 10 on dev), search/type filter, modal with a message → `POST /manageAdoption/create`.
- `/adoption-requests` (`?tab=received` for owners): sent (withdraw PENDING/ACCEPTED) and received (accept/decline PENDING),
  pet details via `GET /pets/{id}`. Notification deep link `adoptionRequestDetails` → this page (owner if status PENDING or
  recipientRole provider/owner).
- `utils/Functions/Adoption/adoptionApi.js`; `AdoptionUnavailableError` when the gateway answers 403 "Missing
  Authentication Token" — **`/manageAdoption/{action}` is NOT on the dev API Gateway** (Lambda deploy alone doesn't add it).
- BACKEND FIXES (milo-api adoption-request-service, deployed? — not live-testable until the route exists): only pets with
  availableForAdoption === true; one open (PENDING/ACCEPTED) request per adopter per pet; `ADOPTION_REQUEST_STATUS_TRANSITIONS`
  (PENDING→ACCEPTED/REJECTED/WITHDRAWN, ACCEPTED→WITHDRAWN, rest final). Tests `test/adoption/adoption-requests.test.js` (6).
- Verified: 6/6 throwaway Jest; live browse (10 adoptable, own excluded); dev build compiles; signed-out → /home; eslint.

## Deployed backend check 2026-11-30 (after the user's AWS deploy) — dev API
- PASS self-match refused; PASS canceled match can't be accepted; PASS second favourite refused (no duplicate);
  PASS PUT /user with customRole/role → not stored (stored customRole stayed "admin"); PASS distinct pet uids.
- NEW FIX: a PUT whose body is empty after stripping (e.g. only `role`) answered `{}` → now `status:error "No updatable
  fields provided."` (test `test/security/empty-update.test.js`) — needs another deploy.
- Not verifiable with an admin token: owner-only field redaction (admins see everything) — check with a normal user token.
- Still missing on the API Gateway (Lambda deploys can't add them): `/manageAdoption/{action}`, `/claim-requests/sent`,
  `/summary/{id}`, `/web/services`.
- milo-base had an unfinished merge (HEAD 407f694 + 8d25b13, CI/CD workflows): 5 milo-api files had conflict markers →
  resolved keeping both sides (no `git add`/commit done); a silently duplicated `findRecordById` in the test harness fixed.
  milo-api suite 201/201; no duplicate keys in changed files.

## "verify changes" pass 2026-11-30 (Phases 1.1–2.5 + backend)
- Empirical: full web ESLint 0 errors (24 pre-existing warnings, untouched files); production build OK (`CI=false`,
  BUILD_PATH=temp); cross-page smoke render of 13 new/changed pages with real Navbar + NotificationsProvider + router
  against a fake API — 13/13, no React errors; all 8 live dev API cycles re-run against the DEPLOYED backend — all pass;
  signed-out browser check of 17 routes — 0 exceptions; milo-api suite 202/202.
- Fixed in this pass: (High, backend) other users' `user` records exposed FCM `devices` tokens, IdP identity
  (idpSub/idpEmail/idpMobile/idpName) and idProof type/number to any signed-in user via `GET /user?useQueryFilter=true` →
  added to `OWNER_ONLY_READ_FIELDS.user` (idpUserName kept: chat identity). Needs deploy. (Low) Places pager used the
  merged count; adoption pet lookups now ≤4 concurrent.
- Open decisions: profile `email`/`mobile` of other users remain readable (contact flows?) — product call.
  Notification send endpoints (`sendMsg*`) are still open to any caller (existing, user-approved earlier).
## Phase 2.6 — Unified search, done + live-verified 2026-11-30
- `/search?q=` (navbar "Search" for signed-in users; API 401 without token): `Search/searchApi.js` →
  `GET /userOperations/searchProviders` (query ≥ 2, optional `entityTypes`), results grouped Vets / Day care / Pet services /
  NGOs / Activists / Shops; a hit opens the existing modal after a by-id GET (`/{type}/{uid}`; NgoModal now exported).
  Records are normalized once on open (ProviderDetailModal resets its form when its prop identity changes).
- Verified: 2/2 Jest (request shape, grouping, URL query, open vet + provider, booking-notes not reset, shops inert, type
  filter); live (each type opens by id; entityTypes filter); compile; signed-out → /home; eslint.

## Phase 2.7 — Location lookups, done + live-verified 2026-11-30 (PHASE 2 COMPLETE except gateway-blocked adoption)
- `Lookup/locationLookup.js`: public `GET /lookup/country | state?country | city?country&state` (plain string lists,
  `pageSize` respected; cities only per state — state names are full, e.g. "Uttar Pradesh", not "UP"). Memoized per page
  load; `fetchAllCities("India")` builds the index from all 36 states (4 concurrent, ≈5.5 s, 4,080 cities, 45 KB) and
  caches it in localStorage `milo_city_index_v1` for 7 days (not cached if any state failed).
- `hooks/useCityList`: bundled `INDIAN_CITIES` first (instant/offline) → majors + full list. Used by SearchBox
  autocomplete and the Vets / DayCare "is this a city?" detection (was the static list).
- `LocationFields` (profile + addresses): `<datalist>` suggestions country → states (once country known) → cities.
- Verified: 5/5 Jest (no token sent, memo, cache read/expiry, failed state not cached, hook dedupe, cascade); live index
  build; compile; Vets/DayCare/home render with 0 exceptions; eslint.

## Phase 3.1 + 3.2 — List your business + My listings, done + live-verified 2026-11-30
- `Listings/listingsApi.js`: `LISTING_TYPES` config (vets, creches, ngo, services) = field list per type using the
  stored field names; form/payload/My-listings all derive from it. Field types text/tel/email/number/textarea/tags/days/
  hours ([{from,to}] "hh:mm AM" ⇄ time inputs)/yesno ("Yes"/"No")/bool/select. `buildListingPayload` whitelists config
  fields + location + photos (first = isProfile) + googlePlaceId on create only; NGO mirrors `name`.
- `/list-your-business`: type → optional Google Maps prefill (searchGooglePlaces → googlePlaceDetails `record.draft`,
  `canCreate`, `alreadyListed`, attribution shown) → `ListingForm` (+ LocationFields suggestions, Firebase photo upload
  via the generic users/{uid}/uploads path) → POST. `/my-listings` (user menu): all own listings (default GET = mine),
  verified badge, edit (PUT, no googlePlaceId), remove (DELETE; removable tables soft-remove → filtered out).
- BACKEND FIX (needs deploy): generic PUT called `managePhotos` without await → photo changes that needed a storage
  upload (base64) were dropped; now awaited sequentially (test `test/security/put-photo-upload.test.js`). Harness gained
  `updateRecord`. Suite 203/203.
- Decision pending: owner edits keep `verified` (only create sets false) — a provider can change details after approval.
- Verified: 5/5 Jest; live (4 types create → listed unverified → edit → remove, Google prefill + duplicate googlePlaceId
  refused); compile; signed-out → /home; eslint.

## Phase 3.3 — Provider bookings inbox, done + live-verified 2026-11-30
- `/provider-bookings` (also from /my-listings): one tab per bookable listing (with "N new"), stage tabs New / Confirmed /
  In progress / Completed / Cancelled, actions per status (`PROVIDER_ACTIONS`, mirrors backend transitions), customer
  contact/notes when present. `Bookings/providerBookingsApi.js` uses `GET /manageBookings/providerSummary` +
  `providerBookings` (from the merged 8d25b13 code — the DEPLOYED Lambda answers "Unsupported operation") and falls back to
  my listings + received bookings (`fetchEntireCollection('/bookings')` filtered serviceOwner = me).
- `manageBookings.js` rewritten on apiClient (old one console.logged the auth token and ignored status:error).
- My Bookings (`getBookings`) now keeps only bookings I made — the read scope also returns bookings I received.
  Booking notifications with recipientRole "provider" deep-link to /provider-bookings.
- BACKEND (needs deploy): `BOOKING_STATUS_TRANSITIONS` enforced in `bookings-service.updateStatus` for providers
  (admins may correct): CREATED→CONFIRMED/APPROVED/REJECTED/CANCELED, confirmed→IN_PROGRESS/COMPLETED/CANCELED/NO_SHOW,
  IN_PROGRESS→COMPLETED/CANCELED, rest final. Test `test/bookings/booking-status-transitions.test.js`; suite 206/206.
- Verified: 3/3 Jest; live (throwaway listing + booking → fallback finds it → CONFIRMED → IN_PROGRESS → COMPLETED → cleanup);
  compile; signed-out → /home; eslint.

## Phase 3.4 — Submit a place + My places, done + live-verified 2026-11-30
- `LISTING_TYPES.places` with `api: "managePlaces"` → create `POST /managePlaces/create`, update `PUT /managePlaces/update`
  ({uid,…}), delete `DELETE /managePlaces/delete?uid`, list `GET /managePlaces/list` (every status of my venues).
  Config gained: `{value,label}` options (place enums from the places label maps), `multi` (amenities), dotted keys
  (`contact.phone` → contact object), `editOnly` (status; owner options Draft / Submit for review / Closed — a PUBLISHED
  status isn't an option so editing never demotes it). `listingStatus()` shows place status vs `verified` for others.
- Verified: 2/2 Jest; live (Google draft for places, create → PENDING_REVIEW, listed, update + DRAFT → hidden from the public
  directory, delete); compile; signed-out → /home; eslint.

## Phase 3.5 — Marketplace, done + live-verified 2026-12-01 (PHASE 3 COMPLETE)
- `/marketplace` (signed-in; dev gateway has no `/web/market`): tabs Shops (all shops via `fetchEntireCollection('/market')`,
  text filter) / Find a product (`searchMarketCatalog`) + shops that carry it (`searchMarketByItems`, near me). Shop modal
  shows the ACTIVE catalog + reviews (`serviceType="market"`). `Market/marketApi.js`.
- GATEWAY: no `/market/{uid}` route at all (GET/PUT/DELETE → 403 "Missing Authentication Token"). Workarounds:
  `fetchShop` = `GET /market?uid=` in both read scopes; shop edit/delete via the generic `/crud/market/{uid}` route,
  configured once as `LISTING_TYPES.market.byIdPath`. Remove the override when `/market/{uid}` is added.
- Shop owners: create/edit shops in List your business / My listings; "Manage catalog" →
  `/my-listings/catalog/:marketId` (`/manageMarketCatalog/list|create|update|delete`): price, category, visibility
  (Listed/Out of stock/Hidden), in stock, Firebase photos.
- Verified: 5/5 Jest; live (shop create → 2 items → invalid category refused → update to INACTIVE → shopper view hides it →
  shop edit + delete via /crud → nothing left); compile; signed-out → /home; eslint. Product search returns 0 for new
  items until the search_index sync job runs.

## Phase 4.1 — Community posts (image zeals), done + live-verified 2026-12-01
- `/community` (signed-in; navbar "Community"; quick action "Post about your pet" → `/community?new=1`): tabs Feed /
  My posts (`?tab=mine`), composer (caption ≤120, story, ≤5 Firebase photos, optional pet → `entityType:"pets"`,
  `entityRef`). `Zeals/zealsApi.js`, `pages/Community/{Community,ZealCard}.jsx`, `Others/mapWithConcurrency.js`.
- Moderation is PRE-moderation (backend): create stores verified=false and strips client `verified` (owner PUT can't
  self-approve — verified live). Admin approves with `PUT /admin/verify/static_zeal?uid&verified=true` (works on dev;
  `/supervisorOperations/*` has NO gateway route). My posts shows Published / Waiting for review / Not approved
  (last supervisor reject|block|remove comment). Admin unverify via /admin/verify leaves no comment → shows "Waiting".
- Feed: `GET /zeals/find?type=IMAGE&pageNo&pageSize` (backend rewritten, NEEDS DEPLOY). Deployed Lambda answers
  "Unsupported operation" → fallback: `fetchEntireCollection('/staticZeal')` filtered verified + has photos, newest
  first, client-paged, 60 s cache. Remove the fallback after deploy.
- Likes `/likes/static_zeal/{uid}` (serviceType = table name; `staticZeal` → "No service found"), optimistic toggle,
  already-liked = success. Comments `/comments/static_zeal/{uid}`: ONE per user per post (metadata dedupe) → UI shows
  others' + mine and edits/deletes mine. Counts from `summary.totalLikes/totalComments`, liked from `summary.userLikes`.
- Author names: `GET /user?useQueryFilter=true&userName=` (others' profiles readable), ≤4 in flight, session cache;
  my own posts show "You" (others scope excludes the caller). NOTE: dev still returns devices/idpEmail on other users
  until the OWNER_ONLY_READ_FIELDS backend fix is deployed.
- Verified: 8/8 Jest; live (create → not in feed → self-approve ignored → admin approve → in feed → like ×2 (dup ok) →
  comment + edit → summary 1/1 → unlike/delete comment → unverify → out of feed → delete); compile; signed-out → /home;
  eslint. Backend: 6 new tests, suite 212/212.

## Phase 4.2 — Chat: BLOCKED 2026-12-01
- App chat is Firestore (same project `miloapp-d189a`; web already has `db` in src/firebase.js): `chats/{chatId}`
  (`userIds` = refs `users/<firebaseUid>`) + `chatMessages` {message, uidOfSender, nameOfSender, timeStamp, imageUrls,
  imageCount}. Chat-doc fields, room creation/listing and Firestore rules are defined in milo-flutter (not in this
  workspace). Don't write guessed docs — get the schema + rules first. milo-chat WebSocket appears superseded.

## Phase 4.3 — Personalised home ("For you"), done + live-verified 2026-12-01
- `components/ForYou/ForYou.jsx` on the Home page (signed-in only): `GET /home`; "📍 Near me now" → `POST /home
  {lat,long}` (live feed around the browser position). Rails from `Home/homeApi.js` `HOME_SECTIONS` config (add an
  entry to show another backend section), ≤8 cards each, "See all" to the directory. L&F rail = LOST/FOUND only;
  community rail = verified only (deployed Lambda doesn't filter yet).
- BACKEND (needs deploy): home-service now applies `buildPublicVisibilityFilter` (milo-helper; shared with the zeals
  feed) on the guest, personalised and pre-computed paths, and `redactOwnerOnlyFields` on every section — dev
  currently leaks services UPI/IFSC/DOB/govt ID + activists idProof to guests via /web/home, and shows unapproved
  zeals. Test `test/home/home-visibility.test.js`; harness `findRecords` now treats pageNo/pageSize as pagination and
  has `countRecords`. Suite 217/217.
- Verified: 3/3 Jest; live (GET + POST near Noida → 9 rails with links/images); compile; signed-out home renders
  without the section; eslint.

## Phase 4.4 — Report user, done + live-verified 2026-12-01 (PHASE 4 done except 4.2 chat — blocked)
- `components/ReportUser/ReportUserButton.jsx` (+ `Users/reportUserApi.js`): "Report" trigger → dialog (category
  radio: ABUSIVE_MESSAGES / ABUSIVE_BEHAVIOUR / STALKER / OTHER (details required), details ≤1000) → `POST /reportUser
  {toUserName, category, reason}`. Hidden for my own content. Used on community posts + comments, other users' pet
  profiles ("Report owner"), L&F details ("Report user", signed-in).
- BACKEND (needs deploy): `services/report-user-rules.js` wired into service.js — create validates category, no
  self-report, target must exist; reads scoped to the reporter (`readScope fromUserName`, admins all; the generic
  userName scoping never applied because reports have no userName → `?useQueryFilter=true` listed every report);
  PUT admin-only; DELETE reporter or admin (generic owner check passed for anyone). Test
  `test/security/report-user.test.js`; harness gained `deleteRecord`. Suite 220/220.
- Verified: 4/4 Jest; live POST with the web body + cleanup; compile; UI check; eslint.

## Phase 5.1 — Community moderation (admin), done + live-verified 2026-12-01
- `/dashboard/community` (`Panel/pages/ZealModeration.jsx`, sidebar "Trust & Safety → Community posts"): photo posts /
  video reels (video shows transcoding status + "Open video" link — no HLS player), filters Pending / Published /
  Rejected·Blocked / All with counts, actions by state (approve, reject+reason, block+reason, unblock) and delete.
- `Admin/zealModerationApi.js`: `PUT /supervisorOperations/{staticZeal|videoZeal}/{action}?uid&comments` (sets
  verified + audit comment the author sees) → on gateway 403 "missing route" falls back to `PUT /admin/verify/
  {static_zeal|video_zeal}?uid&verified` (no audit note; "already has same verified status" = done) and tells the admin
  once. `apiClient.isMissingGatewayRoute` is now shared (adoption + L&F claims use it).
- Verified: 5/5 Jest; live (create → approve → approve again → reject → admin list both scopes → admin delete);
  compile; signed-out /dashboard/* → /home; eslint.

## Phase 5.2 — Reported users queue (admin), done + live-verified 2026-12-01
- `/dashboard/reports` (`Panel/pages/ReportsQueue.jsx`, sidebar "Reported users"): reports grouped by reported user
  (open first; category counts), "Review reports" table (when, reporter, category + reason, status, admin note) with
  Actioned / Dismiss / Reopen, "Manage user" → existing `/dashboard/manage_user?username=`. `Admin/reportsAdminApi.js`.
- Shared `Users/userDisplayNames.js` (`fetchUserDisplayNames`, moved out of zealsApi) — cached, ≤4 in flight.
- BACKEND (needs deploy): `REPORT_USER_STATUS` + fields status/adminNote/reviewedBy/reviewedAt; new reports OPEN with
  client triage fields stripped; admin PUT whitelisted to status/adminNote (validated) with server-stamped reviewer.
  Tests in `test/security/report-user.test.js`; suite 221/221. Legacy reports (no status) = OPEN.
- Verified: 3/3 Jest; live (admin reads all, triage PUT DISMISSED + note, cleanup); compile; signed-out → /home; eslint.

## Phase 5.3 — L&F / claims / adoption oversight (admin), done + live-verified 2026-12-01
- `/dashboard/oversight` (`Panel/pages/Oversight.jsx`, sidebar "L&F · claims · adoption"): tabs Lost & Found reports
  (all, status filter + counts, Open, admin Delete), Found-pet claims, Adoption requests. Rows are tagged with the tab
  they were loaded for (no stale-column render on tab switch). `Admin/oversightApi.js` loaders return
  `{ rows, unavailable? }` so a missing gateway route shows a notice instead of breaking the page.
- BACKEND (needs deploy): admins-only `GET /claim-requests/received?scope=all` (reuses the existing gateway route) and
  `GET /manageAdoption/list?role=all`. Test `test/security/admin-oversight-lists.test.js`; suite 223/223.
- Verified: 2/2 Jest (×3 runs); live read of all three sources (52 L&F; claims scope ignored until deploy; adoption
  403 missing route → notice); compile; signed-out → /home; eslint.

## Phase 5.4 — Notification console (admin), done + live-verified 2026-12-01
- `/dashboard/broadcast` (`Panel/pages/BroadcastConsole.jsx`, sidebar "Send notification"): `POST /notifications/trigger
  { templateKey: GENERAL_ANNOUNCEMENT|SERVICE_UPDATE, recipients: {type: ALL|USER|USERS, …}, overrides: {title, body,
  imageUrl?} }`. Validation (one userName for USER, title ≤65, message ≤240, https image), live preview, "Send to
  everyone" needs a confirm, default audience = me (test). Result summary from `result.results.PUSH` (inbox entries,
  devices reached/failed, duplicates). Missing `refId` → engine generates a unique notification id.
  GROUP/TOPIC audiences not exposed. `Admin/broadcastApi.js`.
- Verified: 4/4 Jest; live (trigger to my own account only → inbox entry → deleted; no FCM tokens on the admin user);
  compile; signed-out → /home; eslint.

## Phase 5.5 — Activists + pet shops (admin), done + live-verified 2026-12-01
- `Panel/pages/DirectoryAdmin.jsx` driven by `Admin/directoryAdminApi.js` `ADMIN_DIRECTORIES` (activists, market):
  `/dashboard/all-activists`, `/dashboard/all-shops` (sidebar Master Controls). Table + search + verified filter,
  details row, Verify / Unverify (prompt for an optional reason → `PUT /admin/verify/{type}?uid&verified&reason`, the
  owner gets the registration-status notification). Shops: full catalog in the row (`/manageMarketCatalog/list`, every
  status) with Hide/List (`updateItem` with the item's own fields) and Delete. Admins sign in with Cognito, so the public
  `/my-listings/catalog/:id` page (Firebase-only `useRequireLogin`) isn't used from the dashboard.
- Verified: 2/2 Jest; live (admin verify flip+restore on activists and market; admin create → hide → delete a product
  on another user's shop); compile; signed-out → /home; eslint.

## Phase 5.6 — Places review queue (admin), done 2026-12-01
- `/dashboard/places-review` = `MasterTable type="placesPending"`: same data/columns as all-places with the status
  filter pre-set (`Filters.placesPendingFilter()` → status eq PENDING_REVIEW); rows open the existing places detail page
  (approve/edit/close). Live: managePlaces/list has 2 PENDING_REVIEW + 1 CLOSED. 1/1 Jest, compile, eslint.

## Phase 5.7 — Support view (sandbox, admin), done + live-verified 2026-12-01
- `/dashboard/support-view?username=` (`Panel/pages/SupportView.jsx`; "Support view" button on Manage user; sidebar):
  requires an acknowledgement checkbox, then loads — with `enable-sandbox-mode: true` + `sandbox-username` headers PER
  REQUEST (`Admin/supportViewApi.js`) — the user's profile (`/loggedInUser`), pets, bookings (split made / received),
  listings (vets/creches/ngo/services/market), L&F reports and inbox (POST inbox read). GETs only. The profile must come
  back as the requested user (unknown userName → backend resolves "Guest") before anything else loads.
- Backend facts: sandbox honoured only when the IdP token has custom:role admin; activity log gets sandBoxModeOn +
  orgUser (admin). Gateway CORS preflight allows `*` headers. A global "view as" would break admin endpoints (sandbox
  swaps currentUser) and public pages are Firebase-gated — hence the read-only page.
- Verified: 3/3 Jest; live (real user → all records theirs; unknown → Guest → nothing loaded); compile; eslint.

## Phase 5.8 — Admin dashboard metrics, done 2026-12-01 (PHASE 5 COMPLETE)
- `/dashboard` (`Panel/pages/Dashboard.jsx`) shows cards from `GET /admin/metrics` (`Admin/metricsApi.js`
  `METRIC_SECTIONS`: label, attention metric → "N need attention" badge, link to the admin page; unknown backend
  sections render raw). Old Lambda ("Unsupported operation") / non-admin → info notice.
- BACKEND (needs deploy): admin-service `metrics` action (admin-only, GET) counting `ADMIN_METRICS_CONFIG` sections in
  parallel (removed listings excluded, `sinceDays` windows on crdt; failed count → null). Gateway `/admin/{action}` (ANY)
  already routes it. Test `test/security/admin-metrics.test.js`; suite 228/228.
- Verified: 3/3 Jest; compile; all 9 new/changed dashboard routes signed-out → /home without exceptions; eslint.

## Deployed backend check 2026-12-01 (after the user's milo-api deploy) — 20/21 PASS
- Live: zeals feed (routing, ok status, hasMore, verified-only, approve → appears), home/web-home (no owner-only
  fields, approved zeals only), reportUser (category/self/unknown validation, OPEN on create, admin PUT whitelist,
  reviewer stamped), admin metrics (all sections, no null counts), empty-PUT message. Script:
  scratchpad `deploy-verify-2.mjs`.
- FAIL — gateway config, not code: `/claim-requests*` resources have NO authorizer on dev (no token → 200; the backend
  only trusts authorizer-verified identity, so every caller is a guest → "You must be signed in"). This breaks ALL
  claim flows (create "might be my pet", received inbox, accept/reject), not just admin scope=all. Fix: attach the same
  milo-auth authorizer as `/lostAndFound` to the claim-requests resources and redeploy the v1 stage.
- Metrics now live: 25 community posts pending review (legacy zeals without `verified`).

## Review fix 2026-12-01 — L&F browse paging
- `fetchLostAndFoundBrowse` now returns `{ items, hasMore }`; `hasMore` = the community page (useQueryFilter=true)
  was full. Own reports merged into page 0 and server-search hits no longer make a short last page enable "Next".
- `fetchMyLostAndFoundReports` sends `pageSize: MY_REPORTS_PAGE_SIZE` (200) unless given — before, only the backend's
  default page of own reports was merged into browse and listed in the "might be my pet" picker.
- Verified: 4/4 Jest, live (backend honours pageSize), compile, eslint, /lost-found renders.

## Review fixes 2026-12-01 (remaining items) — all fixed + verified
- `getBookings` → `{ items, hasMore }`: sends `userName=me`, still drops rows that aren't mine, `hasMore` from the
  unfiltered page (dropped provider rows no longer end paging). MyBookings updated.
- `getAuthToken`: on /dashboard a valid Cognito token wins; elsewhere a live Firebase session wins (a dashboard login
  in the same browser no longer makes public pages show the admin's data); expired Cognito tokens are never sent.
- `getLostFoundStableId` prefers `uid` (route contract; live: API never returns `_id`, sighting.reportId == uid).
- ManageUser: try/catch/finally, "No user selected" / "No user found" states; `getUserInfo` reads others' scope then
  the caller's own record (admin viewing self), returns null when missing.
- BookingTable: reloads on `uid` too, stable `onRowClick`; `getAllBookings` uses apiClient + `fetchEntireCollection`
  (new `params` option) so bookings on the admin's own listings are included.
- Dates: new `Others/localDate.js` (local "YYYY-MM-DD" in/out, addLocalDays, localToday, DD/MM/YYYY). Vet + creche
  checkout use it for min dates, "future"/"today or later" checks, weekday checks and stored dates — fixes "today"
  being bookable before 05:30 IST and off-by-one days behind UTC.
- 29 `throw new Error(err)` rethrows in 24 `utils/Functions` files → `apiErrorMessage(err, fallback)` (backend message
  kept). SupportView booking badge now reads `bookingStatus`.
- Verified: 11/11 Jest, live (bookings userName filter, creche bookings both scopes), full lint 0 errors (21 warnings,
  was 23), production build, signed-out route checks on the build (public, guarded, dashboard) with 0 exceptions.
- Not changed: `getAllBookingsPaginated` (All Bookings table) still reads only useQueryFilter=true (paged — merging
  scopes needs a backend admin list).

- Testing gotchas: CRA Jest has `resetMocks: true` — module mocks must use plain functions (or re-require per test),
  `jest.fn` impls are wiped before each test. Windows + Jest ignore path case; only the webpack build catches it.
  jest.mock factories may only reference variables prefixed `mock`; mock `axios` (ESM) when using requireActual on
  apiClient. ESLint CLI on folders needs `--ext ".js,.jsx,.ts,.tsx"` QUOTED in PowerShell (commas split args).
  There is no `setupTests.js`: component tests import `@testing-library/jest-dom` themselves.

## Phase 6 — Pet registration + insurance dashboard (W1–W6), done + live-verified 2026-12-02
- Backend: milo-base `/petServices/{action}` (ONE gateway route; method + minimum role per action in milo-commons
  `PET_SERVICES_ACTIONS`). Handoff: milo-base `docs/handoffs/platform-pet-services-handoff.md`. Owner screens = Flutter, not web.
- API: `utils/Functions/PetServices/petServicesApi.js` — `callPetService(action, { query, body })` + one named function per
  action; `status:"error"` → `PetServiceError` keeping `allowedStatuses`, `errors[]`, `checklist[]`. Policy files go through
  `uploadPolicyDocument` (createPolicyUploadUrl → `fetch` PUT with EXACTLY the signed headers; dashboard users have no
  Firebase session). Document links: `getDocumentUrl` per click (5 min), opened in a new tab, never stored; agents must
  pass entityType + uid (APPOINTMENT / PET_REGISTRATION / INSURANCE_APPLICATION / INSURANCE_POLICY).
- Rules: `petServicesRules.js` mirrors the backend workflows ONLY to decide which buttons to show (backend re-checks;
  keep in step with db-constants `PET_REGISTRATION_WORKFLOW` / `INSURANCE_APPLICATION_WORKFLOW` /
  `APPOINTMENT_BOOKING_WORKFLOW`) + pure form builders (quotes, payment, policy, document reviews, document types,
  requirement lists, appointment types, centers/weekly schedule). Agent moves need the item claimed; admins act on any.
- Dashboard access (W1, applies to ALL /dashboard pages): `DashBoardPage.jsx` loads the role via `staffSession.js`
  (`GET /loggedInUser` once per stored idToken; `role` = token custom:role) → admin/agent get `<Outlet context={session}>`,
  others a notice. Pages read `useOutletContext()` ({ userName, role, isAdmin, isStaff }). Sidebar gets the role as a prop;
  agents see only "Pet services" (Work queue, Appointments desk); `/dashboard` sends agents to the queue.
- Pages (`Panel/pages/PetServices/`): AgentQueue, RegistrationDetail, ApplicationDetail, AppointmentsDesk,
  PetServicesSettings (+ `settings/*` tabs) and shared `components/*` (StatusBadge, StatusTimeline, DocumentList,
  ConfirmWithReason, ClaimBar, QuoteForm, PaymentForm, IssuePolicyForm, RescheduleModal, useDocumentTypeLabels).
- Verified: 38 Jest (request shapes, error details, upload headers/size, button rules, form builders, session caching,
  dashboard guard, certificate reject flow) — full suite 60/60; eslint clean; production build; live dev check with the
  admin login (30/30: session role, queue/lists/filters, detail reads, policy card + signed PDF link opens, issue-upload
  refused after issue, desk day view + slot picker, readiness ready=true, catalog/requirements/types/centers reads, stale
  settings version refused and nothing changed). Write flows use the same bodies the backend E2E (43/43) exercised.
  Headless Chrome on the local dev server (admin token in localStorage): all 9 page/tab URLs render with real dev data,
  0 exceptions / console errors; center editor opens; queue settles in ~2 s, "Mine" shows the admin's item with Release.
  Scripts: scratchpad `web-petservices-live.js`, `petservices-ui-check.mjs`, `petservices-queue-check.mjs`.
  NOT verified: a real `agent` account (none exists yet — admin stands in); write clicks in the browser (no test data
  in an open state on dev: every E2E record is closed).
- "verify changes" pass 2026-12-02 — fixes: stale-reply guard (request counter) on queue / desk / slot picker /
  requirements loads; quote gate + "Current registration certificate" read the pet's ACTIVE registration
  (`getCurrentPetRegistration`, what shareInsuranceQuote checks) instead of the application's stored registrationId;
  dropped a client-only "reject at least one document" rule the backend doesn't have; Release hidden on closed items;
  every labelled form control has an id (label ↔ input linked; quote rows `quote-<i>-*`); role falls back to the user
  record's `customRole` (backend accepts both); account-check error explains how to recover; appointment note label
  follows the internal toggle; small files show KB. Proved: bucket CORS preflight for the browser policy PUT
  (localhost:3000 + milo.social allowed with Content-Type + x-goog-content-length-range; unknown origin refused).
  Re-run: 64/64 Jest (+AgentForms quote/policy-upload flows), eslint 0, live 30/30, headless 10/10 + queue, existing
  dashboard pages 6/6 under the new guard (overview, reports, broadcast, community, vets; bad token → retry notice).
- TEST SUITE (2026-12-02) — run on every change: `npm run test:pet-services` (12 suites, 263 tests, ~1 min, no network).
  Layout + what each file proves: `scripts/pet-services-check/README.md`. Key pieces:
  * `petServicesContract.test.js` loads milo-base `db-constants.js` (sibling folder; `MILO_BASE_DIR` overrides, skipped
    with a notice when absent) and FAILS when the web's copies drift: actions + methods, statuses, queue open statuses,
    form enums/limits, and the three workflows (buttons shown == moves the backend allows; reasons where required).
    After any backend workflow/enum change, run it first.
  * `petServicesApi.test.js` has a table of every request function and fails if a new one is added without a case.
  * Page/component tests in `Panel/pages/PetServices/__tests__/`, helpers in `.../testing/` (fixtures shaped like real
    replies, `petServicesApiMock()` = real constants + jest.fn per request, `renderPage` with Outlet session, `dialog()`,
    `row(text)`). Lint rules (testing-library/jest plugins) are on for tests: use `within(dialog())` / `within(row(..))`,
    no `.closest()` / `parentElement`, no `expect` inside if/else. Mocks that open a form from a click should resolve on
    the next task (setTimeout 0), or React logs "not wrapped in act".
  * Live checks (not in CI): `npm run check:pet-services:api -- --credentials-file=<json outside repo>` (46 checks,
    read-only + refusals) and `npm run check:pet-services:ui -- --credentials-file=<json>` (headless Chrome against
    `npm start`, 15 checks, screenshots in scripts/pet-services-check/output). Both passed 2026-12-02.
  * Accessibility hooks added for tests and screen readers: action toolbars (`Application actions`, `Certificate
    actions`), queue counter regions; `PET_SERVICES_ACTION_METHODS` exported; callPetService ignores prototype names.
