#!/usr/bin/env node
// Uploads built previews (out/<slug>/<tier>/...) to the preview host, and prints each link.
//
//   PREVIEW_HOST_URL=https://web-sell-preview.<account>.workers.dev \
//   PREVIEW_UPLOAD_TOKEN=... \
//   node host/upload.js --out out [--slug <slug> ...] [--days 30] [--domain yourstudio.site]
//
//   node host/upload.js --delete <slug>     take one preview down now
//
// Expiry: report.json's expiresAt (the date the banner shows); if it has none, now + --days.
// meta.json is uploaded last, so a preview only goes live once all its files are there.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', ico: 'image/x-icon', txt: 'text/plain; charset=utf-8',
  woff2: 'font/woff2', woff: 'font/woff',
};
const SKIP = new Set(['_headers', 'robots.txt']); // the Worker sets headers and robots itself
const TIERS = ['simple', 'medium', 'wow'];
const DEFAULT_ORDER = ['medium', 'simple', 'wow'];

export function parseArgs(argv) {
  const o = { out: 'out', slugs: [], days: 30, delete: [], domain: process.env.PREVIEW_DOMAIN || '', concurrency: 8 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === '--out') o.out = v();
    else if (a === '--slug') o.slugs.push(v());
    else if (a === '--days') o.days = Number(v());
    else if (a === '--delete') o.delete.push(v());
    else if (a === '--domain') o.domain = v();
    else if (a === '--concurrency') o.concurrency = Number(v());
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error(`Unknown argument ${a}`);
  }
  return o;
}

/** meta.json for one built business, from its report.json. */
export function makeMeta(report, { days = 30, now = new Date() } = {}) {
  const tiers = TIERS.filter((t) => (report.built || []).includes(t));
  if (!tiers.length) return null;
  const expiresAt = report.expiresAt || new Date(now.getTime() + days * 86400_000).toISOString();
  return {
    slug: report.slug, name: report.name, tiers,
    defaultTier: DEFAULT_ORDER.find((t) => tiers.includes(t)),
    expiresAt, uploadedAt: now.toISOString(),
  };
}

export function previewLink({ hostUrl, domain, slug, tier }) {
  return domain ? `https://${slug}.${domain}/${tier}/` : `${hostUrl.replace(/\/$/, '')}/${slug}/${tier}/`;
}

async function walk(dir) {
  const files = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) files.push(...(await walk(p)));
    else if (e.isFile()) files.push(p);
  }
  return files;
}

async function api(hostUrl, token, method, path, body, contentType) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(hostUrl.replace(/\/$/, '') + path, {
      method, body,
      headers: { Authorization: `Bearer ${token}`, ...(contentType ? { 'Content-Type': contentType } : {}) },
    });
    if (res.ok) return res.json();
    if (attempt >= 4 || res.status < 500) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
  }
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

/**
 * Uploads one built business (<outDir>/<slug>/) and returns its links, or null when nothing was built.
 * Used by the CLI below and by web-sell-hub step 3: import { uploadPreview } from 'web-sell-builder/host/upload'.
 */
export async function uploadPreview({ outDir, slug, hostUrl, token, domain = '', days = 30, concurrency = 8 }) {
  if (!hostUrl || !token) throw new Error('Set PREVIEW_HOST_URL and PREVIEW_UPLOAD_TOKEN.');
  const dir = join(outDir, slug);
  const report = JSON.parse(await readFile(join(dir, 'report.json'), 'utf8'));
  const meta = makeMeta(report, { days });
  if (!meta) return null;
  const files = [];
  for (const tier of meta.tiers) {
    for (const f of await walk(join(dir, tier))) if (!SKIP.has(f.split(sep).pop())) files.push(f);
  }
  let bytes = 0;
  await pool(files, concurrency, async (f) => {
    const key = [slug, ...relative(dir, f).split(sep)].join('/');
    const body = await readFile(f);
    bytes += (await stat(f)).size;
    await api(hostUrl, token, 'PUT', `/_admin/object/${key.split('/').map(encodeURIComponent).join('/')}`, body, TYPES[f.split('.').pop().toLowerCase()]);
  });
  // meta.json last, so the preview goes live only once all its files are there
  await api(hostUrl, token, 'PUT', `/_admin/object/${encodeURIComponent(slug)}/meta.json`, JSON.stringify(meta), TYPES.json);
  const links = Object.fromEntries(meta.tiers.map((t) => [t, previewLink({ hostUrl, domain, slug, tier: t })]));
  return { slug, name: meta.name, files: files.length, bytes, expiresAt: meta.expiresAt, links };
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(readHelp()); return; }
  const hostUrl = process.env.PREVIEW_HOST_URL, token = process.env.PREVIEW_UPLOAD_TOKEN;
  if (!hostUrl || !token) throw new Error('Set PREVIEW_HOST_URL and PREVIEW_UPLOAD_TOKEN.');

  for (const slug of o.delete) {
    const r = await api(hostUrl, token, 'DELETE', `/_admin/preview/${encodeURIComponent(slug)}`);
    console.log(`deleted ${slug} (${r.deleted} files)`);
  }
  if (o.delete.length) return;

  const slugs = o.slugs.length ? o.slugs : (await readdir(o.out, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
  const results = [];
  for (const slug of slugs) {
    const r = await uploadPreview({ outDir: o.out, slug, hostUrl, token, domain: o.domain, days: o.days, concurrency: o.concurrency });
    if (!r) { console.log(`skip ${slug}: nothing built`); continue; }
    results.push(r);
    console.log(`${slug}: ${r.files} files, ${(r.bytes / 1e6).toFixed(1)} MB, expires ${r.expiresAt.slice(0, 10)}`);
    for (const [t, l] of Object.entries(r.links)) console.log(`  ${t.padEnd(6)} ${l}`);
  }
  if (process.env.UPLOAD_JSON) console.log(JSON.stringify(results));
}

function readHelp() {
  return 'Usage: node host/upload.js --out out [--slug <slug>] [--days 30] [--domain <preview domain>] | --delete <slug>\nEnv: PREVIEW_HOST_URL, PREVIEW_UPLOAD_TOKEN';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
