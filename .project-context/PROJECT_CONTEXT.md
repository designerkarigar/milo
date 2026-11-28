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
- Token for calls: prefer `getAuthToken()` (`utils/Functions/Pets/getAuthToken.js`, waits for Firebase, falls back to localStorage).
  Older utils read `localStorage.idToken` directly; ~6 files carry a private copy of waitForAuth/getAuthToken.
- Logout: `AuthContext.signOut` signs out Firebase + Cognito and resets localStorage (`idToken="0"`, `username="none"`).

## Conventions to follow (co-developer rules)
- New API call → new file in `src/utils/Functions/<Domain>/`, use `BaseUrl` + `getAuthToken()` (never module-level token reads),
  `token` header, unwrap `response.data.response.record`, throw `Error` with backend `message` when present.
- Backend validation errors may arrive as HTTP 200 + `{ status: "error" }` (see `places/updatePlace.js`) — check body status.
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

## Known defects (open as of 2026-11-28)
- disable/enable/signOutGlobally user utils pass `config` as axios body → no token header; disable/enable send no username.
- `Events/events.js` reads idToken at module load → stale/absent token for admin event CRUD.
- Admin MasterTable vets/creches use public `getVets()/getCreches()` (pageSize 20, `/web`).
- Creche booking links use `type=creche` (backend expects `creches`).
- L&F details/sighting/claim modal find report by scanning page 1 of GET `/lostAndFound`.
- `createPet`/`updatePetFromAi` hardcode a specific Noida street address as pet location.
- Admin detail Save marks undecided photos `verified:true`.
- Vet booking disabled when `consultationFee` is 0. Sighting default `seenAt` is UTC shown as local.
- `AppHeaderDropdown` calls `getUserInfo()` without username; crashes when user has no photos.
- `public/index.html` loads 4 non-existent jQuery/Bootstrap scripts (404 every page).
- Testimonial hotlinks dogtopia.com icons + copied claims; Privacy Policy references old EC2 host; Terms page empty.
- Dead code: `interceptor.js`, empty `checkVerification.js`, `useEditMode` (unused), `Card`, `/register` stub.
- Perf: Blog list fetches full HTML of every blog for thumbnails; L&F cards fetch sightings per card.
