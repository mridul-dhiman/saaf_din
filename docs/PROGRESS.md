# SaafDin: Where We Are (session handoff)

Last updated: **2026-11-28**. Read this first when picking the project up on a new machine or in a new session. `docs/HANDOFF.md` is the product spec; this file is the current state and what to do next.

## TL;DR

- App is feature-complete (Phases 1–5) and deployed at **https://saaf-din.web.app**.
- **All three Gemini features work on the live site** as of 2026-11-28 (model `gemini-3.5-flash-lite`): Today plan (badge shows *Planned by Gemini*), Room Scan, and Assistant in English and Hindi. Each call takes about 3–5 s.
- Remaining hackathon deliverable: **the demo video**. Script is in `docs/VIDEO_SCRIPT.md`; the submission guide's rules are summarised at the top of it.

## Set up on a new machine

```bash
git clone https://github.com/mridul-dhiman/saaf_din.git
cd saaf_din
npm install
npm test            # expect 55 passing
npm run dev         # http://localhost:5173

npm install -g firebase-tools
firebase login
firebase use saaf-din   # .firebaserc is gitignored, so this is needed once per machine
```

- No `.env` needed: the Firebase web config (including the public web API key) is in `src/services/firebase.ts`. That key is designed to be public; access is controlled by Firebase rules and console settings.
- Deploy: `npm run build && firebase deploy --only hosting` (hosting site `saaf-din`, serves `dist/`).
- Design zips (`*.zip`) are gitignored; the unzipped `design/` folders are committed.

## Firebase console state (all resolved 2026-11-28)

- **AI Logic:** enabled with the Gemini Developer API backend.
- **App Check:** *unenforced* for Firebase AI Logic. The app doesn't send App Check tokens; if enforcement is switched on, every Gemini call fails with 401 "App Check token is invalid".
- **Anonymous Auth:** enabled.
- **Gemini quota (free tier):** `gemini-3.5-flash-lite` allows ~500 requests/day, while `gemini-3.8-flash` allows only 20/day. `gemini-2.5-flash` is not available to new projects (404). Check limits at https://ai.dev/rate-limit. Avoid automated test loops against the real API: each fresh browser costs 1–2 plan calls.

**Verify:** open https://saaf-din.web.app in an incognito window → *Try a demo household* → the badge next to "Action Plan for Today" goes from *Asking Gemini…* to **Planned by Gemini**.

## Recent work (newest first)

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

1. Check the two script moments that haven't been run yet: what a nonsense location search (`xqzvv`) shows in onboarding, and that the Today plan visibly changes after adopting *Car → Metro* in Swaps.
2. **Re-record the video** (the first take was made while Gemini was down, so it shows the rule-based fallback) following `docs/VIDEO_SCRIPT.md` (under 4 min), upload as unlisted YouTube or public Drive, test the link in incognito, and submit.

## Known gaps (unchanged, also in AGENTS.md)

- Most constants in `src/lib/impact/constants.ts` are literature defaults marked "assumption, not verified" (only the Berkeley Earth cigarette equivalence is confirmed).
- Open-Meteo has no model-run timestamp, so the UI shows "fetched at".
- No indoor sensors; indoor advice is infiltration and ventilation maths.
- Build warns about a large JS chunk (>500 kB). This is harmless but could be code-split if time allows.
