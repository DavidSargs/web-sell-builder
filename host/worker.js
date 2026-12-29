// Preview host: serves every business's preview from one R2 bucket.
//
//   https://<slug>.<PREVIEW_DOMAIN>/            -> redirect to the default tier
//   https://<slug>.<PREVIEW_DOMAIN>/medium/     -> R2 key <slug>/medium/index.html
//   https://<anything else>/<slug>/medium/      -> same, "path mode" (workers.dev test address)
//
// R2 layout (written by host/upload.js):
//   <slug>/meta.json          { slug, name, tiers, defaultTier, expiresAt, uploadedAt }
//   <slug>/<tier>/index.html, styles.css, app.js, img/...
//
// Every response is noindex. After expiresAt the preview answers 410 with an "expired" page,
// and the daily cron deletes its files.
//
// Admin (Authorization: Bearer <UPLOAD_TOKEN>, set with `wrangler secret put UPLOAD_TOKEN`):
//   PUT    /_admin/object/<key>   upload one file
//   DELETE /_admin/preview/<slug> take one preview down now
//   POST   /_admin/cleanup        delete expired previews now

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TIER_RE = /^(simple|medium|wow)$/;
const META_TTL = 5; // seconds the edge keeps meta.json before re-reading R2: a new version shows this fast

const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', ico: 'image/x-icon', txt: 'text/plain; charset=utf-8',
  woff2: 'font/woff2', woff: 'font/woff',
};
const BASE_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

export default {
  async fetch(request, env, ctx) {
    try {
      return await handle(request, env, ctx);
    } catch (err) {
      console.error(err);
      return page(500, 'Something went wrong', 'Please try again in a minute.');
    }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(cleanup(env));
  },
};

async function handle(request, env, ctx) {
  const url = new URL(request.url);

  if (url.pathname.startsWith('/_admin/')) return admin(request, env, url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', ...BASE_HEADERS } });
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': TYPES.txt, ...BASE_HEADERS } });

  // Which preview? Subdomain mode on the studio preview domain, path mode anywhere else.
  const domain = (env.PREVIEW_DOMAIN || '').toLowerCase();
  const host = url.hostname.toLowerCase();
  let slug, rest, base;
  if (domain && host.endsWith('.' + domain)) {
    slug = host.slice(0, -(domain.length + 1));
    rest = url.pathname;
    base = '/';
  } else {
    const m = url.pathname.match(/^\/([^/]+)(\/.*)?$/);
    if (!m) return page(404, 'Not found', 'This link is not a preview.');
    slug = m[1];
    rest = m[2] || '';
    base = `/${slug}/`;
    if (!rest) return redirect(url, base);
  }
  if (!SLUG_RE.test(slug)) return page(404, 'Not found', 'This preview does not exist.');

  const meta = await getMeta(env, ctx, slug);
  if (!meta) return page(404, 'Not found', 'This preview does not exist.');
  if (isExpired(meta)) return page(410, 'This concept preview has expired', 'Ask us for a fresh link if you would like to see it again.');

  // "/" -> default tier
  const parts = rest.split('/').filter(Boolean);
  if (parts.length === 0) return redirect(url, `${base}${meta.defaultTier}/`);
  const [tier, ...file] = parts;
  if (!TIER_RE.test(tier) || !meta.tiers.includes(tier)) return page(404, 'Not found', 'This page is not part of the preview.');
  if (file.length === 0 && !rest.endsWith('/')) return redirect(url, `${base}${tier}/`);
  if (file.some((p) => p === '..' || p === '.' || p.startsWith('_'))) return page(404, 'Not found', 'This page is not part of the preview.');
  const key = [slug, tier, ...(file.length ? file : ['index.html'])].map(decodeURIComponent).join('/');

  const ext = key.split('.').pop().toLowerCase();
  const isHtml = ext === 'html';
  // Never cache past the expiry moment.
  const left = Math.max(0, Math.floor((Date.parse(meta.expiresAt) - Date.now()) / 1000));
  const maxAge = Math.min(isHtml ? 300 : 86400, left);
  // Edge cache first. The key holds the upload's time, so a new version never gets a file of the one before.
  const cache = caches.default;
  const cacheKey = new Request(`https://files.internal/${encodeURIComponent(meta.uploadedAt || '')}/${key}`);
  let res = await cache.match(cacheKey);
  if (!res) {
    const obj = await env.PREVIEWS.get(key);
    if (!obj) return page(404, 'Not found', 'This page is not part of the preview.');
    res = new Response(obj.body, {
      headers: {
        'Content-Type': TYPES[ext] || 'application/octet-stream',
        'Cache-Control': `public, max-age=${maxAge}`,
        ETag: obj.httpEtag,
        ...BASE_HEADERS,
      },
    });
    if (maxAge > 0) ctx.waitUntil(cache.put(cacheKey, res.clone()));
  }
  // Set again for the visitor: Cloudflare writes its own, longer time (4 hours) on what comes from the cache.
  // The browser asks for a page every time, so a change shows as soon as the edge copy is renewed.
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', isHtml ? 'no-cache' : `public, max-age=${maxAge}`);
  return new Response(request.method === 'HEAD' ? null : res.body, { status: res.status, headers });
}

async function getMeta(env, ctx, slug) {
  const cache = caches.default;
  const cacheKey = new Request(`https://meta.internal/${slug}`);
  const hit = await cache.match(cacheKey);
  if (hit) return hit.json();
  const obj = await env.PREVIEWS.get(`${slug}/meta.json`);
  // "Not there" is never kept: a preview that goes online again must work at once.
  if (!obj) return null;
  const meta = await obj.json();
  ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(meta), { headers: { 'Cache-Control': `max-age=${META_TTL}` } })));
  return meta;
}

const isExpired = (meta) => !meta.expiresAt || Date.now() > Date.parse(meta.expiresAt);

// ---- admin ----

async function admin(request, env, url) {
  if (!env.UPLOAD_TOKEN || !(await tokenOk(request.headers.get('Authorization') || '', `Bearer ${env.UPLOAD_TOKEN}`))) {
    return json({ error: 'unauthorized' }, 401);
  }
  const path = url.pathname;
  if (request.method === 'PUT' && path.startsWith('/_admin/object/')) {
    const key = decodeURIComponent(path.slice('/_admin/object/'.length));
    const [slug, ...rest] = key.split('/');
    if (!SLUG_RE.test(slug) || !rest.length || key.includes('..')) return json({ error: 'bad key' }, 400);
    await env.PREVIEWS.put(key, request.body, { httpMetadata: { contentType: request.headers.get('Content-Type') || undefined } });
    return json({ ok: true, key });
  }
  if (request.method === 'DELETE' && path.startsWith('/_admin/preview/')) {
    const slug = path.slice('/_admin/preview/'.length);
    if (!SLUG_RE.test(slug)) return json({ error: 'bad slug' }, 400);
    const deleted = await deletePrefix(env, `${slug}/`);
    await caches.default.delete(new Request(`https://meta.internal/${slug}`));
    return json({ ok: true, slug, deleted });
  }
  if (request.method === 'POST' && path === '/_admin/cleanup') return json(await cleanup(env));
  return json({ error: 'not found' }, 404);
}

async function tokenOk(given, expected) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([given, expected].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(a, b);
}

async function deletePrefix(env, prefix) {
  let cursor, n = 0;
  do {
    const list = await env.PREVIEWS.list({ prefix, cursor });
    const keys = list.objects.map((o) => o.key);
    if (keys.length) await env.PREVIEWS.delete(keys);
    n += keys.length;
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return n;
}

/** Deletes every preview whose meta.json is past expiresAt (or missing). Runs daily from the cron. */
async function cleanup(env) {
  const removed = [];
  let cursor;
  do {
    const list = await env.PREVIEWS.list({ delimiter: '/', cursor });
    for (const prefix of list.delimitedPrefixes) {
      const slug = prefix.slice(0, -1);
      const obj = await env.PREVIEWS.get(`${slug}/meta.json`);
      const meta = obj ? await obj.json() : null;
      // No meta.json: an upload that is still running or failed. Leave it for 1 day before removing.
      if (!meta) {
        const head = await env.PREVIEWS.list({ prefix, limit: 1 });
        const age = head.objects[0] ? Date.now() - head.objects[0].uploaded.getTime() : Infinity;
        if (age < 86400_000) continue;
      } else if (!isExpired(meta)) continue;
      await deletePrefix(env, prefix);
      removed.push(slug);
    }
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return { ok: true, removed };
}

// ---- responses ----

function redirect(url, path) {
  return new Response(null, { status: 302, headers: { Location: new URL(path, url).toString(), ...BASE_HEADERS } });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': TYPES.json, 'Cache-Control': 'no-store', ...BASE_HEADERS } });
}

function page(status, title, text) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center;color:#222"><div><h1 style="font-size:22px;margin:0 0 8px">${title}</h1><p style="margin:0;color:#555">${text}</p></div></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': TYPES.html, 'Cache-Control': 'no-store', ...BASE_HEADERS } });
}
