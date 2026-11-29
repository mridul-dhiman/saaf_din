# SaafDin: Where We Are (session handoff)

Last updated: **2026-11-29**. Read this first when picking the project up on a new machine or in a new session. `docs/HANDOFF.md` is the product spec; this file is the current state and what to do next.

## TL;DR

- App is feature-complete (Phases 1–5) and deployed at **https://saaf-din.web.app**.
- **All three Gemini features work on the live site** as of 2026-11-28 (model `gemini-3.5-flash-lite`): Today plan (badge shows *Planned by Gemini*), Room Scan, and Assistant in English and Hindi. Each call takes about 3–5 s.
- Remaining hackathon deliverable: **the demo video**. Script is in `docs/VIDEO_SCRIPT.md`; the submission guide's rules are summarised at the top of it.

## Set up on a new machine

```bash
git clone https://github.com/mridul-dhiman/saaf_din.git
cd saaf_din
npm install
npm test            # expect 197 passing
npm run dev         # http://localhost:5173

npm install -g firebase-tools
firebase login
firebase use saaf-din   # .firebaserc is gitignored, so this is needed once per machine
```

- No `.env` needed: the Firebase web config (including the public web API key) is in `src/services/firebase.ts`. That key is designed to be public; access is controlled by Firebase rules and console settings.
- Deploy: `npm run build && firebase deploy --only hosting` (hosting site `saaf-din`, serves `dist/`).
- Design zips (`*.zip`) are gitignored; the unzipped `design/` folders are committed. On the original machine the two Stitch export zips were moved out of the repo to `../saaf_din_archive/`.
- Before pushing, run what CI runs: `npm run lint && npm run format:check && npm run typecheck && npm run test:coverage && npm run build`.

## Firebase console state (all resolved 2026-11-28)

- **AI Logic:** enabled with the Gemini Developer API backend.
- **App Check:** *unenforced* for Firebase AI Logic. The app doesn't send App Check tokens; if enforcement is switched on, every Gemini call fails with 401 "App Check token is invalid".
- **Anonymous Auth:** enabled.
- **Gemini quota (free tier):** `gemini-3.5-flash-lite` allows ~500 requests/day, while `gemini-3.8-flash` allows only 20/day. `gemini-2.5-flash` is not available to new projects (404). Check limits at https://ai.dev/rate-limit. Avoid automated test loops against the real API: each fresh browser costs 1–2 plan calls.

## GitHub repo state (2026-11-29)

- **CI:** `.github/workflows/ci.yml` runs on every push to `main` and on pull requests: lint, Prettier check, typecheck, tests with coverage (report uploaded as the `coverage` artifact) and build. Actions: `checkout@v5`, `setup-node@v5` (Node 22), `upload-artifact@v7`, all on the Node 24 runtime, so there are no deprecation warnings.
- **GitHub Pages: disabled.** It had been publishing the raw `main` branch at `mridul-dhiman.github.io/saaf_din` and running a "pages build and deployment" job on every push. The app is hosted only on Firebase, as the hackathon rules require.

**Verify:** open https://saaf-din.web.app in an incognito window → *Try a demo household* → the badge next to "Action Plan for Today" goes from *Asking Gemini…* to **Planned by Gemini**.

## Recent work (newest first)

- **2026-11-29: second code-quality pass** (AI evaluation 96.33; Code Quality 88 was the only high-impact score with room). One commit each:
  - `dfad1d9` `src/lib/time.ts`: one copy of the HH:mm helpers (`addHoursToTime` existed three times).
  - `4123ed7` `src/services/storage.ts`: every localStorage key named in one place, with `readJson`/`writeJson` that never throw (about 20 try/catch blocks removed). Fixes found on the way:
    - Day keys used the UTC date, so in India a plan made between midnight and 05:30 was filed under the previous day.
    - Adopted swaps were one Firestore document per swap and un-adopting never cleared it; they're now one list on `users/{uid}`.
    - Dead writes removed, including Onboarding's second Firestore save.
  - `16d2732` `src/hooks/useForecast.ts` replaces five copies of the forecast fetch (Today, Swaps, Simulator, Assistant, onboarding preview), and ignores a slow reply for a previous location.
  - `d85eb66` The Assistant's welcome, starter questions, offline replies and action receipts move to pure, tested `src/lib/ai/assistantFallback.ts`. AssistantPage: 441 → about 300 lines.
  - `45bd1d0` About 70 hard-coded English strings in onboarding moved to `onboardingForm` in `en.ts`/`hi.ts`, so the Hindi toggle now covers the whole form. The three `alert()` calls are replaced by inline messages.
  - `0fa7cbf` Gemini: one `callWithRetry` loop (`geminiClient.ts`) and a prompt module (`geminiPrompts.ts`) shared by plan, room scan and assistant. `gemini.ts`: 455 → 155 lines, behaviour unchanged.
  - Tests 169 → 197, statement coverage about 89%. Not yet pushed or deployed at the time of writing.
  - **Repo size:** GitHub reports about 8.5 MB, against a 10 MB submission limit. `design/` is 8.3 MB of it, and AGENTS.md says not to edit it.

- `24d141e` **2026-11-29: contradictory window actions fixed.** The plan validator only rejected overlaps for the *same member*, so household-wide window actions were never compared. Gemini could open windows while another action kept them shut or ran the purifier. Now:
  - In `src/lib/ai/validatePlan.ts`:
    - `ventilate`, `keep_closed` and `run_purifier` are always household-wide.
    - Opening windows may not overlap keeping them shut or the purifier.
    - With the forecast passed in, ventilating is rejected when `canVentilateToday` is false or during the worst window.
  - A rejected plan is retried once with the reason, then falls back to the rule-based plan, as before.
  - The prompt states these rules and asks for the part of the day in window titles ("Keep windows shut during the morning peak", "Open windows in the clean afternoon").
  - The same-day Gemini plan cache key is versioned (`saafdin_plan_v2_…`, `PLAN_RULES_VERSION` in `src/services/gemini.ts`), so plans validated under old rules aren't reused. Bump it whenever plan validation changes.
  - **Live check:** two fresh demo-household plans were valid on the first Gemini call. Windows shut 06:00–14:00, open 14:00–16:00, purifier from 16:00, all household-wide with no overlaps. Tests: 159 → 169.

- **2026-11-29: video-script dry run on the live site, and fixes.** Running the script's steps in a fresh browser found that several didn't behave as written. Fixed:
  - `5931bcc` **Swaps:** with nothing saved, the page showed *Car → Metro* and home cooking as already adopted, while Today and Gemini saw no swaps. Adopting Car → Metro actually un-adopted it. New users now start with nothing adopted.
  - `2cb93b2` **Onboarding:**
    - First-time visitors start with no location and no members, instead of the demo household, so following the script no longer duplicates Aarav and Dadi.
    - Typed text no longer becomes the location. *Continue* and the later step tabs stay disabled until a place is picked from search, a city chip or GPS, and Habits needs at least one member.
    - A search with no matches says "No places found for …".
    - Out-of-order geocoder replies are ignored. Live, the reply for `xq` arrived after the one for `xqzvv`.
  - `5653f12` **Sidebar:** before onboarding is finished, it no longer shows the demo household ("New Delhi, South Ext", "Dadi's Household · 4 family"); it shows "Set up your household".
  - `c742dfd` **Plan titles:** member-specific actions show the member's name ("Aarav: Wear N95 mask during commute"). Gemini often gives two commuters identical titles, which also gave their checkboxes identical labels (`src/lib/impact/actionTitle.ts`).
  - `7f8eba9` **Video script** updated: the Simulator section now matches the real screen (activity, time of day and member dropdowns; no duration or mask inputs), and the onboarding and Swaps steps describe the new behaviour.
  - **Live re-check after deploy:**
    - `xqzvv` shows the no-results message and keeps *Continue* disabled.
    - *Lajpat Nagar* can be picked, and the household starts empty.
    - Adopting *Morning Office Commute* saves it, and Gemini re-plans Today with a different plan.
    - Gemini's plan could still contain contradictory-looking window actions; fixed in `24d141e` (see above).

- **2026-11-29: quality pass after the AI evaluation** (scores: code quality 86, testing 83, accessibility 96). One commit per step:
  - Tooling: ESLint (typescript-eslint, react-hooks, jsx-a11y), Prettier, `@vitest/coverage-v8`, jsdom + Testing Library; GitHub Actions CI (`.github/workflows/ci.yml`).
  - Code quality: removed every `any` (validators take `unknown` and narrow with type guards); `console.*` routed through `src/services/logger.ts` (dev-only except errors); hook dependency warnings fixed; the repeated per-member loop in `actionImpact.ts` extracted to `sumRestingExposure`.
  - Structure: Onboarding split into `LocationStep`, `FamilyStep` and `HabitsStep`; Today split into `useDailyPlan`, `ActionCard`, `ImpactSummaryCard`, `FamilyCard`, with the impact-card maths moved to pure `src/lib/impact/dailyTotals.ts`.
  - Tests: 55 → 197. The impact test file is split per module; new tests cover the Gemini, Firebase and Open-Meteo services (mocked SDK and fetch) and every screen. Coverage is about 88% of statements, up from 29%.
  - Accessibility: labels tied to every form control, icon ligatures `aria-hidden`, Room Scan markers are keyboard-operable buttons, dialogs have `role="dialog"` and close on Escape, plus a skip link, named nav landmarks and `aria-pressed`/`aria-current` on toggles and steps.
  - Hosting: security headers (`nosniff`, `X-Frame-Options: DENY`, referrer policy, Permissions-Policy allowing only geolocation) and immutable caching for `/assets`. Deployed 2026-11-29.
  - CI actions bumped to v5 (`checkout`, `setup-node`) and v7 (`upload-artifact`) to clear the Node 20 deprecation warning (`65db4d8`, `9f56be1`, `ece1179`). GitHub Pages switched off in the repo settings.
  - Fixed (`f90aaae`): Simulator *Add to My Plan* used to only toggle its label. It now adds the scenario to Today as a plan action whose receipt comes from the impact model, tracks the added state per scenario, and can be undone. User-added actions from the Simulator and Assistant share `src/services/customPlan.ts`.
  - Fixed (`3be4e89`), found by checking the live site: for a moment after the Simulator opened, its forecast was still loading but *Add to My Plan* already worked, so an early click saved an action with no PM2.5 figure. Adding is now disabled until the forecast loads; removing is always allowed.
  - **Live check (2026-11-29, headless Chrome against https://saaf-din.web.app):** adding a scenario shows it on Today with figures from the impact model, the added state follows the selected scenario, and removing it takes it off Today, including after a reload. The commute scenario correctly shows no µg figure, because Metro means more PM2.5 exposure for this household, so nothing is avoided.
- `d8e8fb6`: AI fixes found by testing against the live Gemini API:
  - Room Scan accepts marker coordinates on 0–100 or 0–1000 scales (Gemini mixes scales; before this, valid findings were dropped).
  - An empty Room Scan result shows *Room Analysis Inconclusive* instead of retrying, which used to produce invented findings (e.g. "pet dander" for a cat photo). The prompt asks for `[]` when the photo isn't a room.
  - Assistant `recommendedAction` must have a title, start and end (schema-enforced); an incomplete one is dropped instead of defaulting to a made-up 10:00–12:00 window with an impact number.
  - The plan validator treats `memberId: "null"` (text) as household-wide.
- `c3980fd`: switched the model to `gemini-3.5-flash-lite`; quota (429) errors no longer trigger a retry.
- `560bac7`: `README.md`; Firestore initialised with `ignoreUndefinedProperties` (plan sync was failing on `undefined` fields).
- `5d1452e`: this file.
- `9afff5c` (on `main`, pushed, deployed): **Plan-source badge** on Today (*Asking Gemini…* / *Planned by Gemini* / *Rule-based plan · Gemini unavailable*), in English and Hindi. It also fixed two bugs:
  - the plan cache key ignored adopted swaps, so adopting a swap never re-planned;
  - Today passed swap **ids** to Gemini, so the prompt contained empty swap objects. It now passes the full `HABIT_SWAPS` records.
  - Also added `docs/VIDEO_SCRIPT.md`.
- `c815ed0` and earlier: Phases 1–5 and review fixes; see `git log`.

## Last live smoke test (2026-11-28, after `d8e8fb6`)

| Check | Result |
|---|---|
| Today plan (demo household) | *Planned by Gemini*, valid first time |
| Room Scan: kitchen photo | Two prioritised fixes with markers |
| Room Scan: cat photo | *Room Analysis Inconclusive* (correct edge case) |
| Assistant EN: "Should Aarav wear an N95 mask to school today?" | Grounded reply plus action *Wear N95 Mask to School*, 07:30–15:00, Aarav |
| Assistant HI: "दादी के लिए आज शाम टहलना ठीक है?" | Hindi reply plus a Hindi-titled action, 17:00–18:00, Dadi |

In Room Scan, use your own photo for the video. "Try with Sample Room" shows a labelled canned example, not a live call.

## Next steps

1. **Re-record the video** (the first take was made while Gemini was down, so it shows the rule-based fallback) following `docs/VIDEO_SCRIPT.md` (under 4 min), upload as unlisted YouTube or public Drive, test the link in incognito, and submit.

## Known gaps (unchanged, also in AGENTS.md)

- Most constants in `src/lib/impact/constants.ts` are literature defaults marked "assumption, not verified" (only the Berkeley Earth cigarette equivalence is confirmed).
- Open-Meteo has no model-run timestamp, so the UI shows "fetched at".
- No indoor sensors; indoor advice is infiltration and ventilation maths.
- Build warns about a large JS chunk (>500 kB). This is harmless but could be code-split if time allows.
