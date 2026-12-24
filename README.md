<p align="center"><img src="docs/brand/magpie-mascot.svg" alt="Magpie mascot: a magpie whose tail is a trace waterfall" width="360"></p>

# Magpie

> Magpies collect shiny things. This one collects your traces, logs and metrics.

A service-first observability interface for the open-source Grafana LGTM stack (Loki, Grafana, Tempo,
Mimir, Pyroscope). It works on the stack you already run:
a service catalog, one page per service, and a trace view you open by pasting a trace ID.

[![The service catalog: health, team, traffic, error rate and latency of six services](docs/images/catalog.png)](https://ahmedie-m.github.io/magpie/)

> Status: early development. Not ready for production.

## How it works

Magpie is a standalone web app served on the same origin as your Grafana. It uses Grafana's own HTTP
API as its backend, so Grafana keeps authentication, permissions, data sources and alerting. No Grafana fork,
no extra database.

```
browser ──> reverse proxy ──> /u/*      Magpie (static files)
                         └──> /*       Grafana ──> Tempo, Loki, Mimir, Pyroscope
```

## Demo

**[Open the live demo](https://ahmedie-m.github.io/magpie/)**, or run it yourself with `npm run dev`. Neither
needs a Grafana: the real Grafana client answers from responses recorded from Grafana, for made-up services.
It defaults to the dark theme (Ctrl+Alt+D cycles dark, light and system).

![A trace as a flame graph, with the selected span's details beside it](docs/images/trace.png)

## Quick start (development)

```sh
cd app
npm ci
npm run dev        # the demo, no Grafana needed
npm test
```

Against a local LGTM stack, from the repository root:

```sh
(cd app && npm ci && npm run build)
docker compose -f deploy/compose.yaml up
# open http://localhost:8080/u/
```

## Customization

On purpose, only a product name and a logo (`branding` in `config.json`).

## Service ownership

Telemetry does not say who owns a service. Put that in `catalog.json`, next to `config.json`; no rebuild is needed.
Each entry names a `service` as in `service.name`, and may set `team`, `type`, `tier`, `description`, `repository`,
`runbook` and `onCall`. See [the demo's file](app/demo/catalog.json). Entries with mistakes are skipped and listed in
the app; services without an entry still appear, without an owner.

- `type`: `WEB`, `RPC`, `DATABASE`, `QUEUE`, `CACHE`, `WORKER` or `FRONTEND`
- `tier`: `TIER_1`, `TIER_2` or `TIER_3`

## Requirements on your telemetry

- Every signal carries `service.name`, `deployment.environment.name` and `service.version`.
- Logs carry `trace_id` and `span_id` as Loki structured metadata.
- Tempo's metrics-generator is enabled (span metrics and service graphs).

## Documentation

- [Architecture](docs/architecture.md)
- [Supported Grafana versions](docs/compatibility.md)
- [Glossary](docs/glossary.md)
- [Contributing](CONTRIBUTING.md)

## What is open

The whole app: code, tests, build, demo data and user documentation, under Apache-2.0. Nothing is held back as a paid
version. Planning happens privately; issues and pull requests are welcome.

## Trademarks

This project is not affiliated with or endorsed by Grafana Labs. Grafana, Loki, Tempo, Mimir
and Pyroscope are trademarks of Grafana Labs.

## License

[Apache-2.0](LICENSE)
