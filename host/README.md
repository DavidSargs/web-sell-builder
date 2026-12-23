# Preview host (Cloudflare Worker + R2)

Serves every preview from one bucket, on one studio domain, one subdomain per business:

    https://<slug>.<preview domain>/          -> default tier (medium if built)
    https://<slug>.<preview domain>/wow/      -> that tier

Before the domain exists it works on the free test address, in path mode:
`https://web-sell-preview.<account>.workers.dev/<slug>/medium/`.

The Worker adds a noindex header and robots.txt to everything, shows a 410 "expired" page after
`expiresAt`, caches near each visitor (never past the expiry), deletes expired previews daily (cron),
and has a token-protected `/_admin/` API that `upload.js` uses.

## One-time setup

```bash
cd host
npx wrangler login                                  # browser: click Allow
npx wrangler r2 bucket create web-sell-previews     # R2 must be enabled once in the dashboard (free tier)
openssl rand -hex 32 | npx wrangler secret put UPLOAD_TOKEN   # same value as PREVIEW_UPLOAD_TOKEN
npx wrangler deploy
```

## Upload

```bash
PREVIEW_HOST_URL=https://web-sell-preview.<account>.workers.dev \
PREVIEW_UPLOAD_TOKEN=<token> \
node host/upload.js --out out                # every business in out/
node host/upload.js --out out --slug <slug>  # one business
node host/upload.js --delete <slug>          # take one down now
```

Expiry comes from `report.json` `expiresAt` (the date the banner shows), else upload time + `--days` (30).

## The preview domain

Previews run on `nookfront.com` (bought 2026-12-23 in the same Cloudflare account):

- DNS: a proxied A record `*` to `192.0.2.1` (a placeholder address; the Worker answers, there is no server).
- `wrangler.toml`: `PREVIEW_DOMAIN` and the `*.nookfront.com/*` route. After a change: `npx wrangler deploy`.
- Uploads: set `PREVIEW_DOMAIN=nookfront.com` (or `--domain nookfront.com`) to print subdomain links.

The studio site and previews share this domain for now. If previews ever get flagged as spam or phishing,
move them to a separate domain so the studio's own site and email are not hurt.
