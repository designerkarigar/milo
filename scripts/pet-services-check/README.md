# Pet services dashboard — test suite

Covers `/dashboard/pet-services/*` (work queue, certificate review, insurance applications, appointments desk, admin
setup) and the `/dashboard` role check. Three layers; run the first on every change, the others before a release.

## 1. Unit + component tests (no network) — every build

```
npm run test:pet-services          # or: CI=true npx react-scripts test --watchAll=false <paths>
```

| File | What it proves |
|---|---|
| `src/utils/Functions/PetServices/petServicesApi.test.js` | Every request function: HTTP method, `/petServices/{action}`, query/body, return value; error details kept (`allowedStatuses`, `errors[]`, `checklist[]`); gateway-missing route; unknown and prototype action names refused; policy upload PUTs exactly the signed headers and refuses oversize files. A test fails if a new request function is added without a case. |
| `src/utils/Functions/PetServices/petServicesRules.test.js` | Button rules per status / role / holder and every branch of the form builders (quotes, payment, policy, document reviews, requirement lists, document types, appointment types, weekly schedule, centers) + date helpers. |
| `src/utils/Functions/PetServices/staffSession.test.js` | Dashboard role from `/loggedInUser` (`role`, then `customRole`), one request per sign-in token, retry after failure, the React hook. |
| `src/utils/Functions/PetServices/petServicesContract.test.js` | **Contract with the backend.** Loads `milo-base/milo-commons/commons/db-constants.js` and fails when the dashboard's copies drift: action names + methods, statuses, queue open statuses, payment modes, departments, processes, scopes, form limits, and the three workflows (every button shown is a move the backend allows, every agent move is offered, reasons required where the backend requires them, COMPLETED/NO_SHOW only after the slot). Skipped with a notice when milo-base isn't next to milo-web (`MILO_BASE_DIR` overrides). |
| `src/Panel/pages/PetServices/__tests__/sharedComponents.test.jsx` | Status badge, history timeline (order, staff-only notes), confirm dialog, document list (signed link per click, new tab without opener, pop-up blocked, refusals, review toggles), claim bar, labels hook. |
| `.../__tests__/AgentQueue.test.jsx` | Counters, tabs, Unassigned/Mine/All, status filter, paging, stale replies ignored, claim → open, lost claim race, release rules, admin assign. |
| `.../__tests__/RegistrationDetail.test.jsx` | Who may verify/reject/revoke in every status, verify/reject/revoke flows with per-document decisions, refusals, claim from the page. |
| `.../__tests__/ApplicationDetail.test.jsx` | Buttons for all 11 statuses, holder vs admin, quote gate on the CURRENT certificate, every status move incl. required reasons and insurer reference, quotes / revise, payment locked to the accepted quote, upload-then-issue, read-only policy. |
| `.../__tests__/AppointmentsDesk.test.jsx` | Center choice + memory, date range, Today, invalid range, moves allowed now vs after the slot, notes (owner / internal), details, certificate link, reschedule slot picker. |
| `.../__tests__/PetServicesSettings.test.jsx` | Admin-only, tabs, readiness card, document types (create/edit/deactivate), requirements (save with version, conflict banner, discard), requirements editor, appointment types, centers (department filter, hours editor, overrides, refused close). |
| `.../__tests__/agentForms.test.jsx` | Quote form (1-5 quotes, revise), payment form, policy form (uploads, type/size checks, multi-file, no requirements). |
| `.../__tests__/dashboardShell.test.jsx` | `/dashboard` access by role, agents redirected to the queue, sidebar per role, every page registered in `routes.js`. |

Shared test helpers: `src/Panel/pages/PetServices/testing/` (fixtures shaped like real replies, module mocks, render
helper). CRA runs Jest with `resetMocks: true` — set mock return values in tests, not in the mock factories.

## 2. Live API check (dev, admin) — after a backend deploy

```
npm run check:pet-services:api -- --credentials-file=<json {"username","password"} outside the repo> [--api=<base /v1>]
```

Every request the dashboard makes, against real data it discovers itself. Read-only: the only writes are requests the
backend must refuse (stale settings version, invalid types, wrong method, moves on issued applications), and it
verifies nothing changed. Exit 0 = pass, 1 = a check failed, 2 = could not sign in.

## 3. Live UI check (headless Chrome) — before a release

```
npm start                                   # in another terminal (dev API)
npm run check:pet-services:ui -- --credentials-file=<json> [--app=http://localhost:3000] [--chrome=<chrome path>]
```

Opens every pet-services page and tab plus two existing admin pages, fails on missing content, page exceptions or
console errors, opens (never submits) the new document type / new center dialogs. Screenshots in `output/`
(git-ignored).

## Not covered automatically

Clicking the write actions against the live API (verify, quotes, payment, issue) needs an OPEN application or
certificate on dev; the backend's own end-to-end run (`milo-base/milo-test/e2e/pet-services-journey.js`) creates and
walks one through every step.
