# Contributing

Thanks for your interest.

## Before you code

1. Look for an existing issue, or open one describing the problem.
2. For a larger change, describe the approach in the issue first and link the official documentation it relies on.
3. Use the names in [docs/glossary.md](docs/glossary.md). One name per concept.

## Development

```sh
cd app && npm ci
npm run dev
npm test
npm run build
node ../scripts/check.mjs
```

## Rules checked in CI

- No booleans in contracts (`app/src/contracts`): use enums or string unions.
- No em dashes in any file.
- Type check, unit tests and build must pass.

## Pull requests

- Small and focused. Link the issue.
- Describe what you changed, how you tested it, and what is left undone.
- Conventional commit subjects (`feat:`, `fix:`, `docs:`, `chore:`, `test:`).

## Code of conduct

Participation is governed by our [Code of Conduct](CODE_OF_CONDUCT.md).
