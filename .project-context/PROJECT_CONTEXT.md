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
- Odd placement: `MatchMaking` page lives at `src/images/svgfiles/MatchMaking.jsx`.

## Auth model (two systems — know which one a screen uses)
- Public: Firebase Auth (Google/Facebook/phone OTP/email) in `LoginModal` → `syncMiloProfileAfterFirebaseAuth`
  (GET `/loggedInUser`, POST `/user` when `userName === "Guest"`) → localStorage `idToken`, `username`, `role`, `token=1`.
- Admin `/login`: Cognito via POST `/auth/signIn` (`_Login`) → same localStorage keys.
- `/dashboard` guard = `ProtectedRoute` reading localStorage `token===1` (client-only). Admin nav when `role==="admin"`. Backend must enforce.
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
- **BACKEND/INFRA — admin user ops cannot work from any client:** API Gateway routes `/cognitoAdminOperations/{action}`
  to the milo-api Lambda, which has no handler ("Entity type is unknown"); the real handler (milo-auth
  `manageCognitoAdminOperations`) only answers `/idpAdminOperations/*`, which has no gateway route. Affects Disable,
  Enable, Global sign-out and Delete user. Web calls are correct (token, body/query, GET for sign-out) once routed.
- Admin NGO / services / users tables use `useQueryFilter=true` only → miss the admin's own records; switch to
  `fetchEntireCollection` when touched.
- Testimonial hotlinks dogtopia.com icons + copied claims; Privacy Policy references old EC2 host; Terms page empty.
- Dead code: `useEditMode` (unused), `Card`, `/register` stub.
- Perf: Blog list fetches full HTML of every blog for thumbnails; L&F cards fetch sightings per card.
- Signed-out visit to an L&F detail URL shows "Network Error" (API gateway rejects token-less calls without CORS headers);
  L&F pages should redirect to login like the list page does.
