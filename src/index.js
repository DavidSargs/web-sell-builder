// web-sell-builder: turns one site.json into static preview sites, one folder per tier.
//
//   import { listTemplates, build } from 'web-sell-builder';
//   const report = await build({ templateId: 'starter', tiers: ['medium'], site, assetsDir, outDir });
//
// Output: <outDir>/<slug>/<tier>/{index.html, styles.css, app.js?, img/*, robots.txt, _headers}
//         <outDir>/<slug>/report.json
import { readdir, readFile, mkdir, writeFile, copyFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname, extname, resolve, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateSite, tierShortfall, SCHEMA_VERSION } from './validate.js';
import { esc, slugify } from './util.js';

export { validateSite, SCHEMA_VERSION };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES_DIR = join(ROOT, 'templates');
export const ALL_TIERS = ['simple', 'medium', 'wow'];

/** Every template with its template.json (id, name, niches, tiers, fields). */
export async function listTemplates() {
  const out = [];
  for (const entry of await readdir(TEMPLATES_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = JSON.parse(await readFile(join(TEMPLATES_DIR, entry.name, 'template.json'), 'utf8'));
    out.push(manifest);
  }
  return out;
}

export async function getTemplate(id) {
  const manifest = (await listTemplates()).find((t) => t.id === id);
  if (!manifest) throw new Error(`Unknown template "${id}". Run with --list to see templates.`);
  const mod = await import(pathToFileURL(join(TEMPLATES_DIR, id, 'index.js')).href);
  return { manifest, render: mod.render };
}

/** "all" or a list like ["simple","wow"] → valid tier names, in order. */
export function parseTiers(tiers) {
  const list = Array.isArray(tiers) ? tiers : String(tiers ?? 'medium').split(',');
  const clean = list.map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (clean.includes('all')) return [...ALL_TIERS];
  const bad = clean.filter((t) => !ALL_TIERS.includes(t));
  if (bad.length) throw new Error(`Unknown tier(s): ${bad.join(', ')}. Use simple, medium, wow or all.`);
  return ALL_TIERS.filter((t) => clean.includes(t));
}

/** Stable, hard-to-guess slug: name + 6 hex chars from the business id (and an optional secret salt). */
export function makeSlug(site, salt = process.env.BUILDER_SLUG_SALT ?? '') {
  if (site.preview?.slug) return slugify(site.preview.slug);
  const h = createHash('sha256').update(`${salt}:${site.id}`).digest('hex').slice(0, 6);
  return `${slugify(site.business?.name)}-${h}`;
}

/**
 * Builds the chosen tiers for one business.
 * @param {object} o
 * @param {string} o.templateId
 * @param {string[]|string} o.tiers  "all", "simple,wow", ["medium"]...
 * @param {object} o.site            site.json contents (schema 0.1)
 * @param {string} o.assetsDir       folder that photo/logo paths in site.json are relative to
 * @param {string} o.outDir
 * @param {string} [o.studioName]    shown in the preview banner
 * @returns {Promise<object>} the report (also written to <outDir>/<slug>/report.json)
 */
export async function build({ templateId, tiers, site, assetsDir = '.', outDir, studioName }) {
  const { errors, warnings } = validateSite(site);
  const slug = site?.business?.name && site?.id ? makeSlug(site) : null;
  const report = {
    builder: 'web-sell-builder', builderVersion: await version(), schemaVersion: SCHEMA_VERSION,
    template: templateId, id: site?.id ?? null, name: site?.business?.name ?? null, slug,
    expiresAt: site?.preview?.expiresAt ?? null,
    builtAt: new Date().toISOString(), built: [], skipped: [], errors, warnings, checks: {},
  };
  if (errors.length) return report;

  const { manifest, render } = await getTemplate(templateId);
  const wanted = parseTiers(tiers);
  // Photos whose files are missing don't count towards a tier's minimum
  const usable = [];
  for (const p of site.photos ?? []) {
    if (await exists(isAbsolute(p.file) ? p.file : join(assetsDir, p.file))) usable.push(p);
    else warnings.push(`photo not found: ${p.file}`);
  }
  const counted = { ...site, photos: usable };
  const bizDir = join(outDir, slug);

  for (const tier of wanted) {
    const tierDef = manifest.tiers[tier];
    if (!tierDef) { report.skipped.push({ tier, reason: `template ${templateId} has no ${tier} tier` }); continue; }
    const short = tierShortfall(counted, tierDef.requires);
    if (short) { report.skipped.push({ tier, reason: short }); continue; }

    const dir = join(bizDir, tier);
    await mkdir(join(dir, 'img'), { recursive: true });
    const ctx = await copyAssets(counted, assetsDir, dir, warnings);
    const page = render(counted, tier, ctx, manifest);
    const html = wrapPage(page, site, { studioName, tier });
    await writeFile(join(dir, 'index.html'), html);
    await writeFile(join(dir, 'styles.css'), page.css);
    if (page.js) await writeFile(join(dir, 'app.js'), page.js);
    await writeFile(join(dir, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    // Netlify / Cloudflare Pages header file: keeps search engines out even if a page is copied without its meta tag.
    await writeFile(join(dir, '_headers'), '/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n  Referrer-Policy: no-referrer\n');
    report.checks[tier] = await quickChecks(dir, html);
    report.built.push(tier);
  }
  report.warnings = [...new Set(warnings)];
  await mkdir(bizDir, { recursive: true });
  await writeFile(join(bizDir, 'report.json'), JSON.stringify(report, null, 2));
  return report;
}

async function version() {
  return JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')).version;
}

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

/** Copies photos and a local logo into <dir>/img and returns their relative paths. Remote logo URLs are kept as they are. */
async function copyAssets(site, assetsDir, dir, warnings) {
  const photoSrc = [];
  for (const [i, p] of (site.photos ?? []).entries()) {
    const from = isAbsolute(p.file) ? p.file : join(assetsDir, p.file);
    const name = `photo-${String(i + 1).padStart(2, '0')}${extname(p.file).toLowerCase() || '.jpg'}`;
    if (await exists(from)) {
      await copyFile(from, join(dir, 'img', name));
      photoSrc.push(`img/${name}`);
    } else {
      warnings.push(`photo not found: ${p.file}`);
      photoSrc.push(null);
    }
  }
  let logoSrc = null;
  const logo = site.brand?.logo;
  if (logo && /^https:\/\//i.test(logo)) logoSrc = logo;
  else if (logo) {
    const from = isAbsolute(logo) ? logo : join(assetsDir, logo);
    if (await exists(from)) {
      const name = `logo${extname(logo).toLowerCase() || '.png'}`;
      await copyFile(from, join(dir, 'img', name));
      logoSrc = `img/${name}`;
    } else warnings.push(`logo not found: ${logo}`);
  }
  return { photoSrc, logoSrc };
}

/** Full HTML document: noindex, preview banner and expiry overlay are always added here, not left to templates. */
function wrapPage(page, site, { studioName = 'web-sell', tier }) {
  const name = site.business.name;
  const expiresAt = site.preview?.expiresAt ?? null;
  const expiryNote = expiresAt ? ` · Link expires ${esc(expiresAt.slice(0, 10))}` : '';
  const expiryScript = expiresAt
    ? `<script>(()=>{if(Date.now()>Date.parse(${JSON.stringify(expiresAt)})){document.documentElement.innerHTML='<body style="font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0"><p>This concept preview has expired.</p></body>'}})();</script>`
    : '';
  return `<!DOCTYPE html>
<html lang="${esc(page.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="googlebot" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="generator" content="web-sell-builder ${esc(tier)}">
<title>${esc(page.title)} · Concept preview</title>
<meta name="description" content="${esc(page.description)}">
${expiryScript}
<link rel="stylesheet" href="styles.css">
<style>.preview-banner{position:relative;z-index:50;background:#111;color:#fff;font:600 13px/1.4 system-ui,sans-serif;text-align:center;padding:8px 12px}.preview-banner span{opacity:.75;font-weight:400}</style>
</head>
<body>
<div class="preview-banner" role="note" data-preview-banner>Concept preview <span>· Not the official website of ${esc(name)} · Made by ${esc(studioName)}${expiryNote}</span></div>
${page.body}
${page.js ? '<script src="app.js" defer></script>' : ''}
</body>
</html>
`;
}

/** Cheap checks on the built page. The full checker (WEB-21) runs later on the output folder. */
async function quickChecks(dir, html) {
  const missingImages = [];
  for (const m of html.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    const src = m[1];
    if (/^https?:/i.test(src)) continue;
    if (!(await exists(join(dir, src)))) missingImages.push(src);
  }
  const leftovers = ['undefined', 'null', 'NaN', '{{', '[object Object]'].filter((t) =>
    html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').includes(t));
  return {
    noindex: html.includes('name="robots" content="noindex'),
    banner: html.includes('data-preview-banner') && html.includes('Concept preview'),
    missingImages,
    leftovers,
    ok: missingImages.length === 0 && leftovers.length === 0,
  };
}
