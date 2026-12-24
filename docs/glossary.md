# Glossary

One name per concept. Code, docs and UI use these names only.

| Name | Meaning | Not to be called |
|---|---|---|
| service | A logical application component identified by `service.name` | app, component, workload |
| environment | Deployment environment from `deployment.environment.name` | env (in UI text), stage |
| version | Deployed build from `service.version` | release, build |
| identity | The triple (service, environment, version) attached to every signal | tags, labels (for this triple) |
| signal | One telemetry type: metric, log, trace, profile | data type, pillar |
| catalog | The list of all services (also called a software catalog) | service list, inventory |
| service page | The page for one service | service view, dashboard |
| resource | An endpoint or operation of a service, from span name | route, operation, endpoint |
| trace view | The page for one trace | trace detail |
| flame graph | Trace view visualization: spans on a time axis, children below parents, coloured by service | flame chart, icicle |
| waterfall | Trace view visualization: one row per span in tree order | gantt, timeline |
| span list | Trace view visualization: spans grouped by service and resource | span table |
| span panel | Details of the selected span in the trace view | span drawer, inspector |
| time window | The [from, to] range a view is scoped to | time range, period |
| trace ID search | Opening a trace by its ID | global search, omnibox |
| RED | Rate, errors, duration metrics per service or resource | golden signals |
| backend | Grafana's HTTP API, which the app calls | server, API layer |
| data source | A Grafana data source (Tempo, Loki, Mimir/Prometheus, Pyroscope) addressed by uid | datasource connection |
