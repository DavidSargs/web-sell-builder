# web-sell-builder

Static preview builder for the web-sell factory. Input: `site.json` (schema in `schema/site.schema.json`, v0.1). Output: `out/<slug>/<tier>/` plain HTML/CSS/JS plus `out/<slug>/report.json`.

## Commands
- `npm test`: node:test suite
- `npm run example`: build the example into `out/`
- `node bin/build.js --list`: templates

## Rules
- No runtime dependencies. Node 20+, ES modules.
- The builder (`src/index.js`), not templates, adds noindex, the "Concept preview" banner and expiry. Never remove them.
- Never design from scratch per business: templates are fixed, only data, photos and colors change.
- No fake reviews, no invented facts. Text comes only from `site.json`.
- The `site.json` contract changes only with a new `schemaVersion`, agreed with web-sell-hub.
- Escape all data (`esc`, `safeUrl` in `src/util.js`).
- Don't push to GitHub unless David asks.
