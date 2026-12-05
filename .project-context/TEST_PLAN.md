# milo-web — Workflow Test Plan

Covers every user-facing workflow of milo-web (public site + `/dashboard` admin) against the milo-base dev API.
Source of truth for what exists: `FEATURE_GAP_PLAN.md` (feature matrix) and `src/routes.js`. Prepared 2026-12-03.

---

## 1. Scope

**In scope:** public site (signed out and signed in), provider self-service, admin panel, push notifications,
cross-cutting behaviour (route guards, errors, responsiveness, accessibility).

**Out of scope (not testable yet):**
| Feature | Why |
|---|---|
| Chat (1:1, chat partners, block in chat), L&F match room | Not built — needs the mobile app's Firestore chat schema |
| AI breed detection results | OpenAI account has no credits — test only the graceful "unavailable" message |
| Admin disable / enable / sign-out user | Gateway routes `/cognitoAdminOperations/*` to the wrong Lambda (parked) |
| Customer edit / reschedule of a booking | Intentionally not offered — test that it is refused |

**Environments**
| Env | Web | API | Notes |
|---|---|---|---|
| Local | `npm start` → http://localhost:3000 | dev `st40k7zbg3` (ap-south-1) | Main test target |
| QA admin | http://129.225.124.156/admin/ | dev | Admin static app |
| Prod | AWS Amplify build | prod `snck1wl3pb` | Missing several routes — run smoke only after prod gateway is updated |

---

## 2. Test accounts and data

### 2.1 Personas
| Persona | Account | Used for |
|---|---|---|
| **Guest** | Signed out | Public pages, guards, guest data rules |
| **Owner A** | Firebase user with ≥ 2 pets, a saved address, some bookings | Most customer flows |
| **Owner B** | A **different** Firebase user with ≥ 1 pet | Two-person flows: matching, adoption, claims, reviews, notifications |
| **Provider** | Firebase user owning a vet, a creche, a service, a shop (+ catalog) and a place | Listings, provider bookings, catalog, owner reviews |
| **Activist** | Firebase user with an activist profile | Activist directory (verified / unverified) |
| **Admin** | Cognito admin (dashboard login) | `/dashboard/*` |
| **QA 1 / QA 2** | `qa.audit.1@milo.social`, `qa.audit.2@milo.social` — Firebase email/password, regular users, created 2026-12-02 through the site's sign-up (passwords kept outside the repo) | Automated signed-in page audit (§8). In the workflow runner (§3.1) QA 1 = **Owner A**, QA 2 = **Owner B**, and the Cognito admin also plays the **Provider** (it owns the throwaway listings) |

Owner A, Owner B and Provider must be three separate accounts — most rules depend on "mine vs someone else's".

### 2.2 Data to prepare (dev DB may be modified freely)
- Listings: at least one **verified** and one **unverified** of each type (vets, creches, services, NGOs, activists, shops, places in each status).
- Pets: Owner B pet with matching enabled; one pet marked available for adoption.
- Bookings: one future (cancellable), one with a past date, one IN_PROGRESS.
- Lost & Found: one LOST and one FOUND report from different users; one with sightings.
- Community: one approved and one pending image post; the one dev reel with a working HLS link (QA nginx).
- `meta` breed records (dog 30 / cat 20) — seeded 2026-12-03.
- A browser with notification permission granted (for push).

### 2.3 Cleanup
Delete what each run creates (bookings, reports, posts, listings, reviews). Match notes can't be cleared once set —
use dedicated test matches for note tests.

---

## 3. How tests run

| Layer | Tool | Coverage today | When |
|---|---|---|---|
| Unit (web) | Jest via `react-scripts test` | 138 suites / 1,468 tests, **87.5% statements / 82.9% branches** (2026-12-04; baseline 15.3%): pages 89.6%, components 95.4%, contexts 100%, Panel 93.8%, utils 80.7%. Page/flow tests render at a URL with `src/testSupport/renderRoute.jsx` (+ `dom.js`, `dates.js`); Panel tests reuse `Panel/pages/PetServices/testing/{render.jsx,mocks.js}`. API-helper tests mock only the HTTP methods: `jest.mock("../Api/apiClient", () => require("../../../testSupport/apiResponses").mockApiClientModule())` + `okResponse` / `errorResponse` / `httpError` — the real response parsing (`Api/apiResponse.js`) runs. Coverage excludes `src/testSupport/**` (package.json `jest`) | Every change |
| Backend | `node --test` in milo-api | 244+ tests | Every backend change |
| **Workflow (API, multi-persona)** | **`scripts/workflow-tests/run.mjs`** (§3.1) | **139 checks** across 13 flows — journeys J1, J2, J4–J7 and the rows listed in §3.1 | **After each milo-api deploy / gateway import** |
| Data checks | `scripts/data-checks/broken-images.mjs` | Every stored image reference (12 collections) resolved like the web and probed | After data imports / before a release |
| Headless UI | CDP scripts (`ui-check.mjs`, `dash-check.mjs`, `master-table-check.mjs`, `reels-play-check.mjs`) | Route guards, admin tables, video playback | After UI changes |
| Standard page checks | `scripts/page-audit/` (headless Chrome, §8) | 20 checks (WEB-01…20) on every route at 1280 / 768 / 390 px | After UI changes and before each release |
| Manual | This plan, §4–§5 | What the runner can't see: UI rendering of each step, push / toasts, uploads, Google Maps prefill, J3, J8 | Before each release |

### 3.1 Workflow runner
```bash
# credential files live OUTSIDE the repo; nothing secret is printed or written
node scripts/workflow-tests/run.mjs \
  --credentials-file=<admin.json { "username", "password" }> \
  --qa-accounts-file=<qa.json { "accounts": [ {email,password}  /* QA 1 = Owner A */, {email,password} /* QA 2 = Owner B */ ] }> \
  [--only=guest,accounts,booking,matching,adoption,lostfound,community,reviews,shop,report-user,notifications,search,home] \
  [--api=<base>]          # default dev; production is refused (the flows create and delete data)
# → PASS / FAIL / SKIP / INFO per catalogue ID, scripts/workflow-tests/output/workflow-results.{md,json}; exit 1 on any FAIL
```
QA accounts sign in through Firebase's email/password REST API with the web's own key (read from the app's `.env`).
Every flow creates its own data (names carry a `wf-<timestamp>` tag) and removes it in `finally` — match requests
can't be deleted through the API, so they are withdrawn (CANCELED) instead.

**Covered rows:** A-01, A-08 · D-01, D-07, D-08, D-09 · P-05, P-06, P-07 · M-01…M-05 · B-01, B-04…B-07 ·
R-01…R-03 · L-01…L-06 · C-01, C-02, C-04 · N-03 · S-04 · X-01 — at API level (rules, permissions, both sides of
each two-person flow, notifications where the backend sends one). The UI for each row is still checked manually.

**Browsers / devices:** Chrome (desktop), Firefox (exercises the hls.js path), Safari macOS + iOS (native HLS, date
inputs), Android Chrome. Widths 360, 768, 1280 px.

**Priority:** **P0** smoke (must pass to ship) · **P1** core workflow · **P2** secondary / edge.

---

## 4. Workflow catalogue

Each row: what to do, what must happen, the negative cases to try. "Auto" = already covered by an automated check.

### 4.1 Auth & account
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| A-01 | P0 | Sign in with Google / email / phone | Guest → Owner A | Profile synced (`/loggedInUser`), bell appears, protected pages open | Brand-new account creates a user record; cancel the popup → still signed out | — |
| A-02 | P0 | Sign out | Owner A | Device unregistered, redirected, protected pages redirect to `/home` | Sign out with network off → still signs out locally | — |
| A-03 | P0 | Admin login `/login` | Admin | Lands on `/dashboard`; admin nav visible | Wrong password; expired Cognito token never sent on public pages | partial |
| A-04 | P1 | Edit profile `/profile` | Owner A | Name / phone / about / location saved; Save disabled until changed; Discard resets | Invalid phone, about > 500 chars, coordinates out of range | — |
| A-05 | P1 | Profile photo | Owner A | Add/Change photo → JPG/PNG/WebP ≤ 10 MB, preview shows, persists after reload (`profilePhoto`); other photos kept | GIF / > 10 MB refused; upload failure toast | API |
| A-06 | P1 | Saved addresses | Owner A | Add / edit / delete an address | Required fields | — |
| A-07 | P2 | Delete account | Throwaway user | Must type DELETE; account and data removed; signed out | Cancel leaves everything | — |
| A-08 | P2 | Report a user | Owner A on Owner B's pet / post / L&F report | Dialog with category + details; success toast | Can't report self; empty details | API |

### 4.2 Discovery & search
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| D-01 | P0 | Vets directory + detail | Guest, Owner A | List, city search / autocomplete, near me, detail modal | Location permission denied; no results | API |
| D-02 | P0 | Day care directory + detail | Guest, Owner A | Same as D-01 | | API |
| D-03 | P1 | Pet services `/pet-services` | Owner A | Filter by type, detail, request booking | Signed out → gateway needs auth | API |
| D-04 | P1 | NGO directory `/ngos` | Guest | Filters (text / city / animal), donate / adoption info, reviews | | — |
| D-05 | P1 | Activists `/activists` | Guest, Owner A | **Verified only**; guest sees no phone/email and a "Sign in to see contact details" link; signed in sees phone/email | Unverified activist never listed or readable by uid | API |
| D-06 | P1 | Places `/places` | Owner A | Type / policy / city filters, near me 10 km, detail + reviews / favourite | | — |
| D-07 | P1 | Marketplace `/marketplace` | Owner A | Shops, shop modal with ACTIVE catalog only, "Find a product", "Shops that carry X" | Hidden / draft items never shown | API |
| D-08 | P0 | Search `/search?q=` | Owner A | Grouped results; "Everything" includes Pets; Pets type = pets only; pet hit opens read-only profile; listing hits open their modal | < 2 chars → hint; no results message; pet search failing still shows providers | — |
| D-09 | P1 | Home `/home` | Guest, Owner A | Guest: public sections; signed in: "For you" rails, "Near me now" | No owner-only fields (bank / ID) on cards | API |
| D-10 | P2 | Blogs / events | Guest | List, detail, "Load more events" | | API |

### 4.3 Pets & adoption
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| P-01 | P0 | Add pet (capture → name → profile) | Owner A | Photo upload, pet created, details editable; type / breed inputs suggest values (`/lookup`) while still accepting free text | 10-pet limit; AI step shows "temporarily unavailable" and the flow continues | lookup API |
| P-02 | P1 | My pets / pet profile | Owner A | View, edit details (type / breed suggestions), save persists | Other user's pet opens read-only | — |
| P-03 | P1 | Delete pet | Owner A | Confirm → gone | | — |
| P-04 | P1 | Show in matching toggle | Owner A | Persists; pet appears / disappears for Owner B in matching | | — |
| P-05 | P1 | Available for adoption | Owner A | Toggle saves; pet appears on `/adopt` | | API |
| P-06 | P1 | Request to adopt `/adopt` | Owner B | Request sent; appears under sent | Own pet can't be requested; duplicate request | API |
| P-07 | P1 | Accept / reject / withdraw | Owner A (received), Owner B (sent) | Status updates on both sides; notifications | Final states stay final | API |

### 4.4 Matching
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| M-01 | P0 | Discover + "Matching as" | Owner A | Suggestions for the chosen pet only; own pets never suggested | No pets → empty state | — |
| M-02 | P0 | ♥ send request / ✕ not interested | Owner A | Sent tab shows it; ✕ hides the pet from future suggestions | Same pair within 30 days refused | — |
| M-03 | P0 | Accept / decline / withdraw | Owner B / Owner A | Status labels update; Matches tab shows accepted | Only INITIATED can be acted on | backend |
| M-04 | P1 | Notes on a request | Owner A + Owner B | Each side adds / edits own note, sees the other's | Empty, > 500 chars, other side's note refused | API |
| M-05 | P1 | Block / unblock | Owner A | Block from a card → pet listed under "Blocked" → Unblock restores | Deleted blocked pet still unblockable | API |

### 4.5 Bookings
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| B-01 | P0 | Book a vet | Owner A | Date / time pick in local calendar, free vets ₹0, booking appears in My Bookings | Past date refused; vet's own account | API |
| B-02 | P0 | Book day care | Owner A | From / to dates, days and amount computed | To before from | — |
| B-03 | P1 | Book a pet service | Owner A | ₹0 request, provider confirms later | | — |
| B-04 | P0 | My Bookings | Owner A | Paged list, status colours, "✓ Verified by Milo" when verified | | — |
| B-05 | P0 | Cancel my booking | Owner A | "Cancel booking" only for CREATED / CONFIRMED / APPROVED with service day not ended; confirm → CANCELED; provider notified | Past / started / closed bookings show no button; API refuses edit, delete, other statuses, double cancel | API (9 checks) |
| B-06 | P0 | Provider bookings `/provider-bookings` | Provider | Per-listing tabs, stages, confirm / reject / complete / no-show follow the lifecycle | Invalid transitions refused | backend |
| B-07 | P1 | Admin booking detail | Admin | Edit status; "Mark verified / Remove verification" with who / when | Customer / non-admin can't verify | API |

### 4.6 Reviews, favourites, likes, comments
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| R-01 | P1 | Write / edit / delete a review (1–5 stars) | Owner A on Provider's listing | Average updates; one review per user | Signed out → login prompt; rating required | — |
| R-02 | P1 | Favourite toggle + `/favourites` | Owner A | Listed on My favourites; removable | | — |
| R-03 | P1 | Owner sees reviews of own listings | Provider | My listings shows average + count, expands to list | No reviews → "No reviews yet" | API |

### 4.7 Lost & Found
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| L-01 | P0 | Report lost / found (wizard) | Owner A | Photo, details (breed suggestions), location, contact choices; appears in list | Required fields; photo upload failure | API |
| L-02 | P0 | Browse / filter / search | Guest, Owner B | Status / type / breed / colour / city filters, text search merged, Load more | Search index lags new reports | API |
| L-03 | P1 | Report detail + sightings | Owner B | Add a sighting; owner is notified; sighting detail page | | — |
| L-04 | P1 | Edit / close / delete own report | Owner A | Edit modal saves; close FOUND → RESOLVED; delete | Others can't edit | API |
| L-05 | P1 | "Might be my pet" claim → accept / reject → sent tab | Owner B → Owner A | Status visible to both; notifications | Claiming own report | API |
| L-06 | P1 | Mark reunited | Owner A | Status REUNITED, reunion photo | | — |
| L-07 | P2 | Lost-pet alert push → opens the report | Owner B (same city) | Push / inbox item deep-links to the report | | — |

### 4.8 Community
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| C-01 | P0 | Create image post | Owner A | ≤ 5 photos, caption, optional pet; shows in My posts as "Waiting for review" | Caption missing / > 120 chars; 6th photo | API |
| C-02 | P0 | Feed, like, comment | Owner B | Approved posts only; like toggles; one comment per user (edit it) | Unapproved post never in feed | API |
| C-03 | P1 | Reels tab | Owner A | Approved + transcoded reels play (Chrome native HLS; Firefox via hls.js); broken links show a message | Empty → "No reels yet" | headless |
| C-04 | P1 | Delete own post | Owner A | Removed from My posts and feed | | — |

### 4.9 Notifications
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| N-01 | P0 | Push permission + registration | Owner A | Device registered on sign-in | Permission denied → app still works | — |
| N-02 | P0 | Foreground toast + badge | Owner A (Owner B triggers e.g. match request) | Toast clickable, unread badge increments | | — |
| N-03 | P1 | Inbox `/notifications` | Owner A | Category tabs, unread only, mark read / all read, delete, load more | | — |
| N-04 | P1 | Click-through (background push) | Owner A | Opens the right page via `/notifications/open`; unsupported pages fall back to inbox | | — |

### 4.10 Provider self-service
| ID | P | Workflow | Persona | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|---|
| S-01 | P0 | List a business (vet / creche / NGO / service / shop / place) | Provider | Google Maps prefill (attribution), new listing unverified / place PENDING_REVIEW | Already-listed Google place blocked; required fields | API |
| S-02 | P1 | Edit / remove listing `/my-listings` | Provider | Saves; **cover photo kept after edit**; status text correct | Others can't edit | — |
| S-03 | P1 | Place status (Draft / Closed / resubmit) | Provider | Status changes reflected | | — |
| S-04 | P1 | Shop catalog | Provider | Add / edit / delete items, price, stock, visibility, photos; main photo kept after edit | Hidden items not on marketplace | API |

### 4.11 Admin panel (`/dashboard`)
| ID | P | Workflow | Expected | Negative / edge | Auto |
|---|---|---|---|---|---|
| AD-01 | P0 | Overview metrics | Cards with counts and links | Metric failure shows "—" | API |
| AD-02 | P0 | Listing tables (vets, creches, services, NGOs, users, places, activists, shops) | Rows load 50 at a time on scroll; "Load all" before filtering; row opens detail | Filters apply to loaded rows only | headless |
| AD-03 | P0 | Verify / unverify listings and activists (with reason) | Owner notified; public visibility follows | | API |
| AD-04 | P1 | Edit a listing, photo accept / reject | Undecided photos stay undecided | | — |
| AD-05 | P1 | Places review queue | Approve / edit / close PENDING_REVIEW places | | — |
| AD-06 | P0 | Community moderation | Approve / reject+reason / block / unblock / delete; video previews play | Reason required for reject / block | headless |
| AD-07 | P1 | Reported users queue | Actioned / Dismiss / Reopen + note | | API |
| AD-08 | P1 | Oversight (L&F, claims, adoption) | All records, filters, admin delete | | API |
| AD-09 | P1 | Broadcast + "Run reminders now" | Test send to me; audience confirm; reminders show scanned / due / notified | Non-admin refused | API |
| AD-10 | P1 | Support view (sandbox) | Read-only view of a user after acknowledgement | | — |
| AD-11 | P1 | Bookings tables + detail (status, verification) | See B-07 | | API |
| AD-12 | P2 | Blog / event CMS | Create / edit with images; public pages show them | | — |
| AD-13 | P2 | Manage user (verify, delete) | Works; disable / enable / sign-out **expected to fail** (known gap) | | — |

### 4.12 Cross-cutting
| ID | P | Check | Expected |
|---|---|---|---|
| X-01 | P0 | Signed-out access to protected pages | Redirect to `/home`; `/dashboard/*` → `/login`; no runtime errors (auto: `ui-check.mjs`, `dash-check.mjs`) |
| X-02 | P0 | Backend errors (HTTP 200 + `status:"error"`) | Backend message shown, no blank screens or stuck spinners |
| X-03 | P1 | Missing gateway routes (403 "Missing Authentication Token") | "Coming soon" / fallback, not a crash |
| X-04 | P1 | Responsive 360 / 768 / 1280 px | Navbar menu, modals, tables usable; no horizontal scroll |
| X-05 | P1 | Accessibility | Keyboard reachable dialogs (Esc closes), labels on inputs, alt text, focus visible |
| X-06 | P2 | Performance | First load acceptable; hls.js only loaded on pages with video; tables don't load everything at once |
| X-07 | P2 | Token expiry | Firebase token refresh mid-session; expired Cognito token not sent on public pages |

---

## 5. End-to-end journeys (multi-persona)

Run these in order after a deploy; each exercises several domains and their notifications.

| J | Journey | Steps |
|---|---|---|
| J1 | **Lost pet reunion** | Owner A reports LOST → Owner B (same city) gets alert → Owner B adds a sighting → Owner A notified → Owner B reports FOUND → Owner A claims "might be mine" → Owner B accepts → Owner A marks reunited |
| J2 | **Booking lifecycle** | Owner A books Provider's vet → Provider sees it, confirms → Admin marks verified → Owner A sees "✓ Verified by Milo" → Owner A cancels → Provider notified; repeat with a past-dated booking (no cancel) |
| J3 | **Business onboarding** | Provider lists a vet from Google Maps → Admin verifies (reason on reject path) → listing appears publicly → Owner A reviews it → Provider sees the review in My listings |
| J4 | **Matching** | Owner A enables matching → Owner B sends ♥ → Owner A accepts, both add notes → Owner A blocks then unblocks |
| J5 | **Adoption** | Owner A marks a pet available → Owner B requests → Owner A accepts → Owner B sees status |
| J6 | **Community moderation** | Owner A posts → not in feed → Admin approves → Owner B likes + comments → Admin rejects another post with reason → Owner A sees "Not approved: reason" |
| J7 | **Shop** | Provider creates shop + catalog items (one hidden) → Owner A finds a product via "Find a product" → hidden item never shown |
| J8 | **Account lifecycle** | New user signs in → completes profile + photo + address → adds a pet → deletes account → data gone |

**Automated (API level, §3.1):** J1 (`lostfound`), J2 (`booking`), J4 (`matching`), J5 (`adoption`), J6 (`community`),
J7 (`shop`); J3's review half via `reviews`. Not automated: J3's Google Maps / admin-verify half, J8 (would delete a
real account).

---

## 6. Execution, exit criteria, reporting

**Order per release:** automated suites (Jest, backend, `scripts/workflow-tests/run.mjs`, headless scripts, page audit) → P0 manual rows → journeys J1–J8 in the UI → P1 → P2 as time allows.

**Exit criteria:** all automated checks green; every P0 row and journey passes on Chrome desktop + one mobile browser; no open defect blocking a P0/P1 workflow; known gaps (§1) unchanged or resolved.

**Defect report:** ID of the failing row (e.g. `B-05`), persona/account, environment + browser, steps, expected vs actual, screenshot, and the API response (`status` / `message`) from DevTools → Network.

**Regression cadence:** automated layers on every change; P0 + journeys before every release and after each milo-api deploy or gateway import.

---

## 7. Known environment caveats (dev)
- Search indexes (`search_index` sync jobs) lag new records — new listings / reports / items may not appear in full-text search until the jobs run; search is exact-word, not typo-tolerant.
- Only one dev reel has a working HLS link; others point at dead hosts or a malformed path (shows the "can't be played" message — expected).
- AI breed detection fails until OpenAI credits are added.
- Admins (Cognito) can't use Firebase-gated public pages — use a separate Firebase account for public flows.
- Lost & Found **browsing is public** (product decision 2026-12-03, reversing the earlier signed-in-only decision). Guests read the list and report details through `/web/lostAndFound[/{uid}]`, which strips `contactDetails`, `userName` (often an email) and `reunitedBy` and ignores guest filters on them (`GUEST_READ_RULES.lost_and_found`). Contacting the reporter, "This might be my pet", reporting, sightings, L&F search and match requests stay signed-in and send guests to the sign-in popup. Live on dev since 2026-12-03 (runner 146/146). For a new environment, deploy milo-api/milo-commons **before** importing the gateway, or the public route leaks reporter fields.
- Prod gateway lacks several routes the web uses (`/web/services`, `/web/market`, `/market/{uid}`, `/supervisorOperations/*`, `/web/activists`) — fallbacks apply; don't run full flows on prod until it is updated.

---

## 8. Standard web-page checks (every page)

Every route is checked against the same 20 standard test cases at three widths — desktop 1280, tablet 768,
phone 390 px. Automated by `scripts/page-audit/` (headless Chrome over the DevTools protocol, dev server on :3000).

### 8.1 Test cases
| ID | P | Test case | Pass criteria |
|---|---|---|---|
| WEB-01 | P0 | Page loads without script errors | No uncaught JavaScript exceptions |
| WEB-02 | P1 | Clean console | No `console.error` output (React warnings included) |
| WEB-03 | P1 | All assets load | No failed requests / 4xx-5xx for scripts, styles, images (WEB-03b: no API 4xx-5xx while loading) |
| WEB-04 | P2 | Page identity (SEO) | `<title>` set and specific to the page; meta description present |
| WEB-05 | P2 | Heading structure | Exactly one visible `<h1>` |
| WEB-06 | P0 | No sideways scrolling | Page width ≤ viewport at every width |
| WEB-07 | P0 | Nothing cut off | No text / image / control extends past the screen edge outside a scrollable area (8 px tolerance; decorative backgrounds excluded) |
| WEB-08 | P1 | Images | Every image loads; every `<img>` has an `alt` attribute (`alt=""` for decorative) |
| WEB-09 | P1 | Links | No empty / `#` / `javascript:` hrefs; every internal link resolves to a real route |
| WEB-10 | P1 | Form labels | Every visible input / select / textarea has a label (`<label>`, `aria-label` or `aria-labelledby`) |
| WEB-11 | P1 | Control names | Every button / link has an accessible name (text, `aria-label`, `title` or image alt) |
| WEB-12 | P2 | Valid DOM | No duplicate element ids |
| WEB-13 | P1 | Document basics | `<html lang>` set; responsive viewport meta present |
| WEB-14 | P2 | Touch targets (phone) | Interactive elements ≥ 24 × 24 px at 390 px |
| WEB-15 | P0 | Clickable | Visible links / buttons / inputs on the first screen aren't covered by another element |
| WEB-16 | P2 | Load time | DOMContentLoaded / load < 5 s on the dev build (production build should be far lower) |
| WEB-17 | P2 | Legibility | No text smaller than 12 px |
| WEB-18 | P1 | Keyboard | Page has focusable controls; no positive `tabindex` |
| WEB-19 | P0 | Access control | Signed-in-only pages send signed-out visitors elsewhere (to `/home`, or the listing for checkouts) |
| WEB-20 | P1 | Unknown URL | Shows a 404 page with a heading and a link home |

Not automated (manual, per release): colour contrast (WCAG AA 4.5:1), visible focus outline while tabbing,
screen-reader announcement of dialogs / toasts, print layout, zoom to 200 %.

### 8.2 Page inventory
| Group | Pages | How audited |
|---|---|---|
| Public (signed out) | `/`, `/home`, `/blogs`, `/blogview`, `/events`, `/vets`, `/daycare`, `/ngos`, `/activists`, `/pet/:id` (sign-in prompt), `/privacy-policy`, `/terms-and-conditions`, `/delete-account` (+ old `/privacy_policy`, `/terms`), `/login`, unknown URL | All 20 checks |
| Public browse, actions need login | `/lost-found`, `/lost-found/:id` (since 2026-12-03) | Signed out: all checks (list/details load from `/web/lostAndFound`, no contact details); signed in: `/lost-found` in the member group |
| Login-only by design | `/adopt`, `/lost-found/:id/sighting`, `/lost-found/:id/sightings/:sid`, `/lost-found/report`, `/lost-found/match-requests`, `/lost-found/match-room/:id` (`FEATURES.md`: Login) | Signed out: redirect check; signed in: `/adopt`, `/lost-found`, `/lost-found/report`, `/lost-found/match-requests` in the member group (see F-1) |
| Signed-in only | `/places`, `/pet-services`, `/marketplace`, `/match-making`, `/match-making/requests`, `/notifications`, `/notifications/open`, `/profile`, `/favourites`, `/search`, `/adoption-requests`, `/list-your-business`, `/my-listings`, `/my-listings/catalog/:id`, `/provider-bookings`, `/community` (+ reels, my posts), `/my-pets`, `/my-bookings`, `/add-pet/*`, `/booking-checkout`, `/vet-booking-checkout` | Signed out: WEB-19 (must redirect). Signed in (**member** group, 27 pages incl. `/home`, `/adopt`, `/lost-found`, `/vets`, `/daycare`, `/activists` in their signed-in state): all checks, logged in through the real login popup as the QA account. Checkouts need a listing passed in navigation state, so they're audited as their redirect only. |
| Admin (Cognito) | all 33 `/dashboard/*` routes incl. detail pages (vets, creches, NGO, services, places, booking, user, event, blog) and pet-services desk | All 20 checks (admin session) |

### 8.3 Running it
```
# 1. dev server on :3000, headless Chrome with --remote-debugging-port=9333
# 2. admin access: a JSON file OUTSIDE the repo with the dashboard login { "username": "...", "password": "..." };
#    the scripts sign in through POST /auth/signIn for a fresh admin token each run (--token-file=<file> also works)
# 3. ids of real records for the detail pages
node scripts/page-audit/audit-ids.mjs --credentials-file=<admin-credentials.json>
# 4. audit (add --only=public|admin|member, --widths=1280,768,390, --paths=/a,/b to re-check pages,
#    --resume to continue an interrupted run). Member pages need the website test account:
#    a JSON file OUTSIDE the repo, { "email": "...", "password": "..." } (or { "accounts": [ … ] }).
#    Run the member group on its own Chrome profile (--cdp=…) so the signed-out groups stay signed out.
node scripts/page-audit/page-audit.mjs --credentials-file=<admin-credentials.json> --member-credentials-file=<qa-accounts.json>
# 5. matrix + findings → scripts/page-audit/output/page-audit-summary.md
node scripts/page-audit/page-audit-summary.mjs
# Re-check only some pages (writes page-audit-results[-group]-recheck.json, keeps the full results):
node scripts/page-audit/page-audit.mjs --credentials-file=<admin-credentials.json> --paths=/blogs,/dashboard/all-vets
# Debug a finding: sizes / styles of elements on admin pages at a given width
node scripts/page-audit/probe.mjs --credentials-file=<admin-credentials.json> --paths=/dashboard/all-vets --selector="input" --width=390
```

### 8.4 Results — first full run, 2026-12-02 (dev, local build)

**Coverage:** 411 page loads (3 widths each).
- **Public, signed out:** 14 pages with content checks, plus 32 route checks:
  - the 23 signed-in-only pages must redirect;
  - the 9 Lost & Found / Adopt pages are login-only by design.
- **Admin:** 29 pages covering all 33 dashboard routes (detail pages counted once).
- **Member:** 26 signed-in pages, logged in as QA 1. The two checkouts are route checks only.

**Pages failing each check: first run → round 1 fixes → round 2 fixes** (each step verified by re-running the audit;
round 2 = full run 2026-12-02 16:20 plus re-checks of the pages changed after it).
Off-canvas admin sidebar items (closed menu, off-screen by design) and the reviewed admin sidebar collapse button are not counted.

| Check | Public + admin (43 pages) | Member (26 pages) | What's left |
|---|---|---|---|
| WEB-01 JS exceptions | 0 → 0 → 0 | 0 → 0 → 0 | — |
| WEB-02 Console errors | 31 → 11 → 11 | 0 → 0 → 0 | Third-party deprecation warnings only: data grid `defaultProps` (10 admin tables), editor `findDOMNode` (`/blogview`) — F-6 |
| WEB-03 Failed assets | 4 → 4 → 4 | 4 → 4 → 4 | Stored images blocked by ORB / 404 (data, F-2); member `/lost-found` also logs Cognito Identity 400s (S3 credentials for guests' Amplify client, harmless) |
| WEB-04 Title + description | 0 → 0 → 0 | 0 → 0 → 0 | Every route now has its own title (route meta) |
| WEB-05 One `<h1>` | 38 → 38 → 0 | 26 → 26 → 0 | — |
| WEB-06 No sideways scroll | 10 → 1 → 0 | 1 → 0 → 0 | — |
| WEB-07 Nothing cut off | 6 → 0 → 0 | 2 → 0 → 0 | *Places to review* grid (8 columns) scrolls its own columns at 1280 px — by design |
| WEB-08 Images + alt | 31 → 7 → 1 | 2 → 2 → 0 | Broken stored event images in the admin events list (data, F-2). Public cards now show a placeholder when an image fails |
| WEB-09 Valid links | 29 → 29 → 29 * | 2 → 0 → 0 | * Only CoreUI's sidebar menu-group toggle (`<a>` without `href`, library markup). Now keyboard-operable via a `role="button"` toggler |
| WEB-10 Form labels | 14 → 11 → 0 | 0 → 0 → 0 | — |
| WEB-11 Control names | 29 → 2 → 1 | 0 → 0 → 0 | Data-grid filter clear button on *Places to review* (library; mouse-only, `tabIndex=-1`) |
| WEB-12 Duplicate ids | 0 → 0 → 0 | 0 → 0 → 0 | — |
| WEB-13 lang + viewport | 0 → 0 → 0 | 0 → 0 → 0 | — |
| WEB-14 Tap targets (phone) | 9 → 10 → 1 | 1 → 0 → 0 | Same data-grid clear button |
| WEB-15 Not covered | 32 → 0 → 0 | 0 → 0 → 0 | Guest redirects to the sign-in popup cover the page behind it — expected |
| WEB-16 Load < 5 s | 0 → 2 → 0 | 0 → 0 → 0 | *Shops* was a cold start: API 1.2 s, catalogue already lazy. Member pages timed > 5 s only while two audits shared the dev server; < 5 s alone |
| WEB-17 Text ≥ 12 px | 3 → 1 → 0 | 1 → 0 → 0 | — |
| WEB-18 Keyboard basics | 0 → 0 → 0 | 0 → 0 → 0 | — |
| WEB-19 Access control | all pass | — | Guests now get the sign-in popup and return to the page after login |
| WEB-20 404 page | fail → pass | — | — |

### 8.5 Defects fixed in this round
| # | Defect | Fix |
|---|---|---|
| 1 | **Navbar links broken from nested pages.** `marketplace`, `match-making`, `daycare` and `vets` were relative links. From `/match-making/requests`, `/add-pet/*` or `/lost-found/:id` they opened the 404 page. | Absolute links (`Navbar.jsx`) |
| 2 | **Filter bars wider than the phone screen** on NGOs, Activists, Pet services, Adopt, Marketplace and Search. An inline `grid-template-columns` overrode the phone layout. | `--pl-filter-cols` custom property (`Places/styledComponent.js` + 7 pages) |
| 3 | **Home "Explore All Pet Care" button partly unclickable.** The decorative wave SVG lay over it. | `pointer-events: none` on the wave |
| 4 | **reCAPTCHA badge over page controls.** It is fixed bottom-right on every page and covered e.g. admin Oversight *Delete*. | Badge hidden; Google's required notice added to the login popup |
| 5 | **Admin panel on phones / tablets:** the sidebar opened over the page, its backdrop blocked every control, and there was a render loop ("Maximum update depth exceeded"). | Sidebar starts closed below 992 px (`Panel/store.js`) |
| 6 | **Admin tables scrolled the whole page sideways** on tablets and phones. | Removed the grid's fixed `minWidth`; the grid scrolls its own columns |
| 7 | **Admin creche / user tables logged `No operator "contains" for filter type "number"`.** | Phone filter typed as text |
| 8 | **Unknown URLs showed only an image** with empty alt: no heading, no text, no way back. | Real 404 page: heading, text, home link, page title |
| 9 | **Pet profile links for signed-out visitors** said "Pet not found", then "Back to My Pets" bounced them home. | Sign-in prompt; the pet loads after login |
| 10 | **My Listings: "+ List a business" pushed the page sideways** on phones. | Header and action row wrap |
| 11 | **Notifications: "Mark all read" and the "unread only" checkbox too small to tap.** | ≥ 24 px targets |
| 12 | **Unlabelled inputs:** Vets / Day care search boxes, admin login. | `aria-label`s |
| 13 | **Admin header controls without accessible names; avatar image without alt.** | Labels / hidden text; decorative avatar `alt=""` |
| 14 | **Text below 12 px:** blog card date on phones (8 px), directory type label, Lost & Found status pills. | ≥ 12 px |

**Round 2 (F-1 … F-5):**

| # | Defect | Fix |
|---|---|---|
| 15 | **F-1 Guests silently bounced to `/home`** from login-only pages (Lost & Found, Adopt, …); shared links lost their target. | `useRequireLogin` → `/home?signin=1&next=<page>`: the navbar opens the sign-in popup with a notice and returns to the page after login (`utils/Functions/Others/signInRedirect.js`, unit-tested; unsafe `next` values rejected) |
| 16 | **F-2 Broken stored images left empty / broken cards.** | `SafeImage` component: the card placeholder (or nothing, in popups) when an image fails — 15 uses across directories, Adopt, Marketplace, Places, Search, For You |
| 17 | **F-3 Many `<h1>` per page; 19 pages sharing 2 titles.** | Section titles → `<h2>`/`<h3>` (Footer, Features, Blog section, Testimonials, Banner, Day care, Events); `RouteMeta` sets a title + description per route (`utils/Constants/pageMeta.js`); admin pages get a visually-hidden `<h1>`; `/blogs` and `/terms` got their `<h1>` |
| 18 | **F-4 Images inside blog posts without alt; post headings competing with the page `<h1>`.** | `prepareBlogHtml` (unit-tested): alt from the post title, headings demoted one level |
| 19 | **F-5 Admin `href="#"` tabs** (Oversight, Pet-services queue / settings); **account menu** an unnamed `<a href="#">`. | Real `<button>`s (`CNavLink component="button"`, `CDropdownToggle custom`) |
| 20 | **F-5 Editor toolbar buttons unnamed; blog title and event form fields unlabelled.** | `labelQuillToolbar` (unit-tested) names every toolbar control; `htmlFor`/`id` on the event form; hidden label on the blog title |
| 21 | **F-5 Data-grid filters unlabelled and ~13 px wide on phones** (columns squeezed to the screen). | `withFilterLabels` (unit-tested) → "Filter <column>"; `withColumnMinWidth` (120 px) so the grid scrolls its columns; booking table drops the library pager (its inputs can't be labelled) |
| 22 | **F-5 *Manage user* scrolled sideways on phones**; profile photo / header avatar broken (`profilePhoto` is now an object). | Action row wraps, long ids break; both read `profilePhoto.url` or a plain URL |
| 23 | **F-5 Small targets / text:** pet-services badge 10.5 px, support-view checkbox, dashboard "Open →" links, login popup "Forgot Password?". | ≥ 12 px text, ≥ 24 px targets |
| 24 | **Sidebar menu groups unreachable by keyboard** (CoreUI renders an `<a>` without `href`). | Toggler content is a `role="button"` with `tabIndex=0`; Enter / Space open the group |

**Round 3 (F-2, F-5, F-6, F-7 — 2026-12-03):**

| # | Defect | Fix |
|---|---|---|
| 25 | **F-6 / F-5 Data grid** (`@inovua/reactdatagrid-community`, last release 2023): `defaultProps` warnings, unlabelled mouse-only clear button. Also a hidden bug: the location filter never matched (it filtered the raw object). | Library removed; own `AdminDataTable` (CoreUI-styled, no new dependency): sticky header, labelled filter row that filters the **shown** text (unit-tested `filterRows`), keyboard-openable rows, live "n of m rows" count. Used by the master tables, all bookings and booking tables |
| 26 | **F-6 Blog viewer** (`react-quill`): `findDOMNode` warning; showing a post scrolled the page. | `react-quill` removed; `QuillViewer` uses `quill` directly, read-only, sets content silently (no focus / scroll) |
| 27 | **F-2 Broken images.** Raw S3 URLs are private (403 → Chrome ORB). | `resolveS3Url` rewrites S3 URLs and bare keys to the CloudFront media host everywhere (unit-tested); event cards use it. Data: `scripts/data-checks/broken-images.mjs` found 15 dead refs (3 pet videos stored as photos, 11 missing L&F photos, 1 NGO photo) — removed on dev; re-scan 0 broken |
| 29 | **Header "Services" menu: first item (Marketplace) unclickable** — 20 px gap between "Services" and the menu; the hover ended on the way down and the menu faded out. Found only with real pointer movement (CDP mouse events), not DOM checks. | "Services" hover area extended over the gap (no layout change) |
| 30 | **Pink "Login" button over the desktop header on short windows (≤ 700 px tall)**, covering "Home" — the hidden mobile menu was only slid up by `100vh` and its content overflowed back into view. Open mobile menu also scrolled away with the page. | Closed menu `visibility: hidden`; open menu `position: fixed`, scrolls itself (`overscroll-behavior: contain`, `safe center`) |
| 31 | **Notification bell dark on the blue header** (navbar `a { color: inherit }` out-ranked the bell's colour). | Bell colour rule raised (`&&`) |
| 32 | **4.2 MB of home-page images** — three photos wrapped in SVG (Features section). | WebP renders (128 KB total, transparency kept) via `scripts/assets/svg-to-webp.mjs`; browser-support data (`caniuse-lite`, `baseline-browser-mapping`) updated in the lockfile only |
| 28 | **F-7 `/terms` empty.** | Draft Terms of Use (19 sections, India / IT Act grievance officer) in `pages/Terms/termsContent.js` with a table of contents — **draft, needs legal review** |

### 8.6 Open findings
| ID | P | Finding | Suggested fix | Owner |
|---|---|---|---|---|
| F-1 | — | ~~Signed-in-only pages silently redirect guests~~ **Fixed (#15).** Lost & Found for guests: **decided 2026-12-03 — public browsing** (list + details through `/web/lostAndFound`, without `contactDetails` / `userName` / `reunitedBy`; actions still need sign-in). Runner checks: L-02 guest list/details without those fields + a `?contactDetails=` probe is ignored, and X-01 guest 401 on the authorized L&F routes. | — | — |
| F-2 | — | ~~Broken stored images~~ **Fixed (#16, #27):** placeholder on failure, S3 → CloudFront rewrite, dev data cleaned. Re-run the data check after imports. | — | — |
| F-3 | — | ~~SEO headings / titles~~ **Fixed (#17).** | — | — |
| F-4 | P3 | ~~Blog images without alt~~ **Fixed at display time (#18).** The editor still saves posts without alt text; an alt-text prompt on image insert would fix it at the source. | CMS enhancement | Web |
| F-5 | — | ~~Admin polish~~ **Fixed (#19–#25).** | — | — |
| F-6 | — | ~~Third-party deprecation warnings~~ **Fixed (#25, #26)** — both libraries replaced. | — | — |
| F-7 | — | ~~`/terms` drafted (#28)~~ **Replaced** by the reviewed Terms v1.1 and Privacy Policy v2.0 (cd7451a, merged 2026-12-03). Open with product: the Delete Account page says deletion is "handled manually" although signed-in users can delete instantly on `/profile`; the grievance officer is not yet named. | Wording decision | Product / legal |
| W-1 | — | ~~Sightings and "mark reunited" fail for every user on dev~~ **Fixed** — gateway import 2026-12-03; runner L-03 / L-06 pass. | — | — |
| W-2 | — | ~~`GET /admin/metrics` as a non-admin → HTTP 500~~ **Fixed** — milo-api deployed 2026-12-03; runner X-01 passes. | — | — |

### 8.7 Workflow runner — first run, 2026-12-03 (dev)
**132 of 139 checks passed** in 52 s (13 flows, three personas). After fixing two checks in the runner itself (the
notification check matched other notifications carrying the run tag), the remaining failures are W-1 (3 sighting
checks + reunite) and W-2 — both fixed in milo-base and waiting for the gateway import / milo-api deploy.
Notes: product search didn't return a brand-new catalogue item yet (index lag, §7); "reject after accept" on adoption
is refused by design (final states stay final).

Reviewed and **not** defects: the admin sidebar collapse button sitting over the last visible menu items at 1280 px (the menu scrolls); the checkouts redirecting to their listing page when opened without a listing; the admin blog editor showing two `<h1>` (the post's own heading inside the editable content).
