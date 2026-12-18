# web-sell-builder

Turns one business's data (`site.json`) into static preview websites: **Simple**, **Medium** and **Wow**, one folder each, plain HTML/CSS/JS.

Right now it holds a **stub template** (`starter`) so the factory pipeline can be tested end to end. Khachik's real templates and builder replace it later, **with the same command, input and output**, so the pipeline (web-sell-hub) doesn't change.

No dependencies. Node 20 or newer.

## Use

```bash
# list templates (id, niches, tiers, required fields)
node bin/build.js --list

# build one tier, several, or all
node bin/build.js --template starter --tiers medium     --data site.json --out out
node bin/build.js --template starter --tiers simple,wow --data site.json --out out
node bin/build.js --template starter --tiers all        --data sites.json --assets ./run-folder --out out

npm test        # tests
npm run example # builds examples/example-gym.site.json into out/
```

From code (web-sell-hub step 3):

```js
import { listTemplates, build } from 'web-sell-builder';
const report = await build({ templateId: 'starter', tiers: ['medium'], site, assetsDir, outDir, studioName });
```

- `--data` holds one site object or an array of them.
- `--assets` is the folder that photo and logo paths are relative to (default: the data file's folder).
- `--studio` is the studio name shown in the preview banner.
- `BUILDER_SLUG_SALT` (env, optional) makes slugs harder to guess.

## Output

```
out/<slug>/report.json          what was built, skipped and why, warnings, quick checks
out/<slug>/simple/index.html    + styles.css, img/, robots.txt, _headers
out/<slug>/medium/...
out/<slug>/wow/...              + app.js (scroll reveal, count-up)
```

The slug is the business name plus a 6-character hash of its id (`degym-platinum-kuta-1fd947`), so it stays the same between rebuilds and isn't easy to guess.

## Rules the builder enforces (from the business plan)

- Every page has `noindex` (meta tag, `robots.txt`, and an `X-Robots-Tag` header in `_headers`).
- Every page has the **"Concept preview"** banner: "Not the official website of …".
- When `preview.expiresAt` is set, the page shows "This concept preview has expired" after that date. The host should enforce expiry too.
- A tier is **skipped** when the data can't fill it (see `requires` in `template.json`). For example, Medium needs 3 photos and 1 review.
- Hours marked `estimated` are shown as "to be confirmed".
- Reviews are only the real ones passed in, with the reviewer's first name and "Google review". Photo credits are shown.
- All text is HTML-escaped. Only http(s), tel: and mailto: links are allowed.

## The contract: `site.json` v0.1

Full definition: [`schema/site.schema.json`](schema/site.schema.json). Example: [`examples/example-gym.site.json`](examples/example-gym.site.json).

Required: `schemaVersion: "0.1"`, `id`, `business.name`, `business.category`, plus one of `business.phone`, `business.email` or `business.mapsUrl`. Everything else is optional, and sections without data are left out.

Changing the contract means bumping `schemaVersion`, and both sides (pipeline and builder) have to agree.

## Adding a template (for Khachik)

1. Make `templates/<id>/template.json`: id, name, niches, tiers (with `requires`) and fields. The pipeline reads this list to show templates in steps 0–1 and the fields to collect in step 2.
2. Make `templates/<id>/index.js` that exports `render(site, tier, ctx, manifest)`. It returns `{ lang, title, description, body, css, js }`. `ctx.photoSrc[i]` and `ctx.logoSrc` are the copied file paths.
3. The builder adds the `<head>`, noindex, banner and expiry itself, so templates can't forget them.
4. Run `npm test`, then tag a version (`v0.2.0`). The pipeline pins a tag, so changes only reach it when we bump the tag.

## Tools

`tools/from-collected.js` converts web-sell-hub step 2 output (`data/runs/<run>/collected.json`) into a `site.json` array. This is a temporary testing helper; the mapping moves into web-sell-hub step 3.

```bash
node tools/from-collected.js ../web-sell-hub/data/runs/<run>/collected.json --only complete > /tmp/sites.json
node bin/build.js --template starter --tiers all --data /tmp/sites.json --assets ../web-sell-hub/data/runs/<run> --out out
```

## Known limits of the stub

- Photos are copied as they are, without resizing or WebP. Images below the hero use `loading="lazy"`.
- A logo given as an https URL is linked, not downloaded. Step 2 should save logos locally.
- The map embed (Medium/Wow) uses Google Maps' keyless embed and loads lazily.
- English only.
