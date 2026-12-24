# Security policy

## Reporting a vulnerability

Do not open a public issue. Use GitHub's private vulnerability reporting on this repository
(Security tab, "Report a vulnerability"). You will get a response within 7 days.

## Scope

Magpie runs in the browser with the user's Grafana session. Issues of particular interest:

- Anything that lets the app act outside the user's Grafana permissions
- Cross-site request forgery or open redirects through the app's routes
- Injection into queries built from URL state (TraceQL, PromQL)

## Supported versions

Pre-1.0: only the latest `main` is supported.
