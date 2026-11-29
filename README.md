# SaafDin: Urban Air Quality Assistant

**Live app:** https://saaf-din.web.app · no sign-up; click **Try a demo household** to skip onboarding.

SaafDin turns the hourly air-quality forecast for your neighbourhood into a personalised daily plan for your household: when to open the windows, how to commute, when the grandparent should walk, what to change in the kitchen. Each suggestion comes with an **impact receipt** showing how much PM2.5 exposure it avoids and how much CO₂ it saves.

Built for PromptWars Virtual, Main Challenge 06:
> *Create a GenAI-powered assistant that suggests low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to a user's location and lifestyle, while clearly explaining the direct impact of their choices.*

| Brief asks for | Where SaafDin does it |
|---|---|
| Low-emission daily routines | **Today**: a time-stamped plan built from the live forecast |
| Indoor air quality hacks | **Room Scan** (photo → fixes) and ventilation windows on **Today** |
| Sustainable alternatives | **Swaps** (habit catalogue) and the **Simulator** (what-if) |
| Tailored to location and lifestyle | Onboarding profile: location, family members, health sensitivities, commute, cooking fuel |
| Clearly explaining direct impact | Impact receipts on every action, plus the **How We Calculate** page |

---

## How the assistant works

The core design rule: **Gemini decides *what* to do and explains *why*; deterministic code computes *how much*.** The model never produces a number that reaches the screen.

```
 Household profile ─┐
                    ├─► Forecast + ventilation windows (pure code)
 Open-Meteo hourly ─┘                  │
 PM2.5 / AQI / weather                 ▼
                         Gemini 3.5 Flash Lite (Firebase AI Logic)
                         structured JSON: action type, title, reason,
                         start/end time, which family member
                                       │
                                       ▼
                         Validator: schema check, rejects any digits
                         in text, unknown member IDs, overlaps
                         → retry once with the error, else rule-based plan
                                       │
                                       ▼
                         Impact model (src/lib/impact)
                         µg PM2.5 avoided · kg CO₂ saved · cigarette-equivalents
                                       │
                                       ▼
                                 Today screen + receipts
```

### 1. Forecast and windows (no AI)
`src/services/forecast/` fetches 24 h of hourly PM2.5, PM10, US AQI and weather from Open-Meteo (CAMS model) for the profile's location. `src/lib/aqi` finds the **best ventilation window** (the cleanest daytime stretch, 06:00–22:00, under 150 µg/m³) and the **worst window**.

### 2. Gemini plans the day
`src/services/gemini.ts` sends Gemini 3.5 Flash Lite, via Firebase AI Logic, the household profile (members, ages, sensitivities, routines, commute, cooking fuel, purifier), a forecast summary and any adopted habit swaps. A response schema forces structured JSON. The system prompt forbids numbers in the text and restricts actions to a fixed set of types.

### 3. Validation and fallback
`src/lib/ai/` checks every reply: schema, allowed action types, real member IDs, valid non-overlapping times, and **no quantities in the text** (`containsQuantity`). A failed reply is retried once with the error message attached. If it fails again, or the network is down, a deterministic rule-based planner takes over. A badge on the Today screen always shows which one you're seeing: **Planned by Gemini** or **Rule-based plan · Gemini unavailable**.

### 4. Impact receipts (no AI)
`src/lib/impact/` turns each action into numbers using documented formulas (full detail in [`docs/IMPACT_MODEL.md`](docs/IMPACT_MODEL.md) and the in-app **How We Calculate** page):

```
inhaled_µg   = Σ_hours  C_outdoor[h] × F_env × F_mask × IR × fraction_of_hour
co2_saved_kg = distance_km × (EF_baseline − EF_alternative) / 1000
cigarettes   = Σ_hours  ΔC_effective[h] × fraction_of_hour / (22 × 24)   (Berkeley Earth)
```

Every constant is listed with its source and a status: *confirmed in source* or *assumption, not verified*.

### Where Gemini is used

| Screen | Gemini's job | What stays deterministic |
|---|---|---|
| **Today** | Choose and explain 4–6 actions for this household and this forecast | Windows, all impact numbers |
| **Room Scan** | Multimodal: find leak points, smoke sources and purifier placement in a room photo and suggest fixes | Image resized in the browser; never stored |
| **Assistant** | Chat answers grounded in the profile, today's forecast and the current plan, in English or Hindi; can suggest an action to add to the plan | Only forecast values supplied in context may be quoted |
| Swaps, Simulator, How We Calculate | (no AI) | Entirely formula-driven |

---

## Features

- **Onboarding**: location search or GPS, family members (age group, asthma or other sensitivities, routines), commute, cooking fuel, exhaust and purifier. Or load a demo household.
- **Today**: AQI hero, a 24 h PM2.5 strip with best and worst windows, the action timeline with completion tracking, impact receipts, per-family-member cards, and a shareable daily impact card.
- **Swaps**: everyday habit alternatives (commute, cooking, puja, fitness) scored against today's forecast; adopted swaps feed into the next Gemini plan.
- **Simulator**: compare two scenarios (activity, environment, mask, duration) for one family member and see the dose difference and trip CO₂.
- **Room Scan**: upload or take a photo and get findings with markers and prioritised fixes.
- **Assistant**: profile-grounded chat with suggested questions.
- **English / हिन्दी** toggle across the whole app, including Gemini output.
- **Works offline**: the last forecast and plan are cached in `localStorage` and shown with their timestamp.

This is screening guidance, **not medical advice**; disclaimers appear on onboarding and the assistant.

---

## Tech stack

- React 18 + Vite + TypeScript, Tailwind CSS, React Router (client-side only, no server code)
- **Firebase (Spark plan):** Hosting, Anonymous Auth, Firestore (profile and plan sync), **AI Logic → Gemini 3.5 Flash Lite** (Gemini Developer API)
- Open-Meteo for air quality, weather and geocoding (no key; behind a `ForecastProvider` interface so it can be swapped for Google's Air Quality API)
- Vitest + Testing Library: 197 tests (impact maths, AQI windows, AI validators, Gemini/Firebase/Open-Meteo services with mocked SDKs, and every screen); about 89% statement coverage
- ESLint (typescript-eslint, react-hooks, jsx-a11y) and Prettier; GitHub Actions runs lint, format check, typecheck, tests with coverage and build on every push

```
src/
  app/            shell, routing (sidebar ≥1024 px, bottom tabs below)
  features/       one folder per screen
  hooks/          useForecast (forecast, windows, loading/error, reload)
  lib/impact/     exposure, CO₂, cigarettes, simulator, rule-based planner, daily totals (pure, tested)
  lib/aqi/        AQI bands, ventilation-window search
  lib/ai/         Gemini response validators, Assistant offline replies
  lib/time.ts     HH:mm helpers shared by planner, simulator and validators
  services/       I/O: gemini.ts (+ geminiClient.ts retry loop, geminiPrompts.ts), firebase.ts,
                  storage.ts (every localStorage key), customPlan.ts, forecast/, logger.ts
  test/           test setup, render helper, forecast fixture
  i18n/           en.ts, hi.ts
docs/             IMPACT_MODEL.md (formulas), HANDOFF.md (spec), PROGRESS.md (current state)
```

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # all tests
npm run test:coverage   # tests plus coverage report in coverage/
npm run lint       # ESLint, including accessibility rules
npm run format     # Prettier
npm run typecheck  # tsc --noEmit
npm run build      # production build to dist/
firebase deploy --only hosting   # needs `firebase login` and `firebase use saaf-din`
```

The Firebase web config is in `src/services/firebase.ts`; no `.env` is needed. To run against your own Firebase project, replace that config and, in the console, enable **Anonymous Auth**, create a **Firestore** database, and enable **AI Logic** with the Gemini Developer API.

## Limitations

- Most physiological and emission constants are literature defaults, labelled *assumption, not verified* in the app; only the Berkeley Earth cigarette equivalence is confirmed.
- Open-Meteo doesn't expose the forecast model's run time, so the UI shows when the data was *fetched*.
- No indoor sensors: indoor advice is based on infiltration and ventilation maths, not live readings.
