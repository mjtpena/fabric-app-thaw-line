# Thaw Line

A per-pipe thermal cooling and freezing model for holiday building closures, showing which risers and branches reach burst risk over the next 48 hours and previewing what a drip, heat trace, or drain-down achieves before facilities signs off the building.

![Screenshot](apps/thaw-line/docs/screenshot.png)


## This repository

```text
apps/thaw-line/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem & standard

When offices close for the winter holiday and heating is set back to 5 °C during a −14 °C cold snap, facilities teams often protect only the pipes that burst last winter. Thaw Line applies an exact exponential cooling step (`T_{k+1} = T_eff + (T_k − T_eff)e^(−Δ/τ)`), latent-heat ice-fraction growth (`L_f = 334 kJ/kg`), and golden-section sensor calibration to rank burst risk across every run.

## What it looks like

- **Centrepiece:** An isometric frosting plumbing blueprint (SVG) with copper, PEX, steel, and CPVC tubes, white crystalline frost creeping from exposed ends, burst-risk swelling with slow drip animation (paused under reduced motion), and a 48-hour forecast scrubber.
- **Lenses (`1`–`5`):** Pipe temp, Hours to freeze, Ice fraction, Exposure, Actions pending.
- **Tools:** Stopcock (drain-and-isolate checklist), Lagging log (insulation upgrades & pipe inventory), Thermowell (sensor readings & golden-section `k` calibration), Frost watch (48-hour forecast chart & entry), Closure sheet (printable holiday sign-off with override enforcement).
- **Fallbacks:** Accessible list view via `ViewToggle`; pure SVG stage works with `?nowebgl` and `prefers-reduced-motion`.

## Prerequisites

- Microsoft Fabric workspace on a capacity with the Fabric Apps workload enabled and Edit permission
- Node.js 20+

## Run locally

```bash
npm install # at repo root
cd apps/thaw-line
npm run dev        # demo mode with deterministic seed and persona switcher
npm run dev:fabric # connected to Fabric
```

## Deploy

```bash
npx rayfin up --workspace-id <id>
```

## Seed

```bash
npm run seed:fabric -- --admin-email you@org.com
```

## How it works

| Entity | Purpose | Row security |
| --- | --- | --- |
| `Building` | Site, occupied/setback mode, holiday closure sign-off | Authenticated create; update/delete `createdBy` |
| `Pipe` | Material, diameter, insulation, exposure, `calibrationK` | Authenticated create; update/delete `createdBy` |
| `SiteHour` | Hourly air temperature and wind forecast | Authenticated create; update/delete `createdBy` |
| `SensorReading` | Append-only pipe surface temperature readings | Authenticated create; no update/delete |
| `ProtectiveAction` | Append-only drip, heat-on, drain, valve-off, insulate log | Create `doneBy`; no update/delete |

Admin-only holiday closure sign-off and the 30-character override reason check are enforced in `src/domain/thermal.ts` and `src/domain/store.ts`.

## Known limits

- Admin role enforcement for holiday closure sign-off is enforced in domain logic rather than GraphQL RLS.
- Single-node lumped thermal model per pipe run; does not model multi-branch convective flow.

## Later

- Direct BMS / Bacnet sensor ingestion for live thermowell readings.
- Automated SMS alerts when a sensor goes silent for 12+ hours.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 10.7 – Thaw Line

**Blurb:** Offices close for the holidays and thermostats drop to 5 °C just as a −14 °C cold snap arrives. Thaw Line models every pipe run on an isometric frosting blueprint—tracking cooling time constants, ice-fraction growth, and burst risk over 48 hours. Facilities teams preview drips, heat trace, or drains, calibrate pipe loss factors against live sensors, and enforce manager sign-off before holiday closure. Built for AI at Work.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
