# Architecture

## System context

```
┌──────────┐   same origin    ┌────────────────┐        ┌───────────────────────────┐
│ Browser  │ ───────────────> │ Reverse proxy  │ /u/* ─>│ Magpie static files │
│ (SPA)    │                  │                │ /*  ──>│ Grafana HTTP API          │
└──────────┘                  └────────────────┘        └─────────────┬─────────────┘
                                                                      │ data source queries
                                                       ┌──────────────┼──────────────┐
                                                     Tempo   Loki   Mimir/Prometheus   Pyroscope
```

- The app has no server of its own. Grafana is the backend: auth, permissions, data sources, alerting.
- Demo builds replace Grafana with Mock Service Worker in the browser.

## Layers (inside `app/src`)

| Layer | Folder | Holds | May import |
|---|---|---|---|
| Contracts | `contracts/` | Types and enums, the one definition of each concept | nothing |
| Core | `core/` | Query building, correlation, Grafana client. Pure TypeScript, no React, no DOM except `fetch` | contracts |
| UI kit | `ui/` | Presentational components and design tokens. No data fetching | contracts |
| Features | `features/` | Pages: catalog, service page, trace view, search. Compose core and UI | contracts, core, ui |
| App | `app/` | Shell, routing, config, bootstrap | everything above |
| Mocks | `mocks/` | Demo-only MSW handlers and fixture generators | contracts, core |

Rules (enforced by dependency-cruiser, see `app/.dependency-cruiser.cjs`):

1. Imports only point down the table; no layer imports a layer below it in the "may import" sense.
2. No import cycles anywhere.
3. Only `app/main.tsx` may load `mocks/`, and only through a dynamic import in demo mode.
4. Features do not import other features; shared pieces move to `ui/` or `core/`.
5. `core/` does not import React.

Code rules (enforced by ESLint):

6. Only `core/net.ts` calls the network; everything else uses its `request()`.
7. Pages, the shell and shared UI never handle Grafana's wire format; from `core/grafanaClient.ts` they may import
   only `GrafanaClient`.
8. Colours and pixel sizes live only in `ui/theme.ts` and `ui/theme.css`.
9. Only `core/time.ts` reads the clock; everything else gets the time passed in.
10. Query text is built only in its language module (`core/promql.ts`, `core/traceql.ts`).
11. Only `ui/useUrlState.ts` reads and writes URL state; pages call `useUrlState()`.
12. Every Grafana loader is in `mocks/loaderTour.ts`, so the demo has fixtures for it.
13. Pages load lazily, and the first load stays within `bundleBudget` in `app/package.json`.

## Data flow

1. A feature reads view state from the URL through `useUrlState()`.
2. It calls a core function with a `GrafanaClient` and data source uids from config.
3. Core builds queries (PromQL, TraceQL), calls `POST /api/ds/query`, and maps frames to contract types.
4. The feature renders contract types with UI kit components.

## Why

- Core is UI-independent so it can be tested without a browser.
- UI kit has no data access so it can be reviewed and themed in isolation.
- Contracts first keeps one definition per concept.
