# Contributing to NOVA

## Development setup

1. Install Node.js 22+ and npm.
2. Run `npm ci`.
3. Copy `.env.example` to `.env`.
4. Configure credentials locally. Never commit secrets.

## Guidelines

- Keep changes focused and preserve existing work.
- Do not weaken sandbox restrictions or approval requirements.
- Add or update tests when changing behavior.
- Never commit credentials, local state, or generated backups.
- Document security implications of changes.

## Validation

Run `npm run typecheck`, `npm run test:routing`, `npm run validate`, `npm run framework`, and `npm run check:scaffold`.

For gateway changes, run `node --check gateway/server.mjs`.

## Pull requests

Include a change summary, tests performed, and security or configuration implications. Identify checks that were not run.
