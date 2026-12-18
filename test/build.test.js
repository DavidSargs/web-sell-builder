import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, listTemplates, parseTiers, validateSite } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const examples = join(here, '..', 'examples');
const example = async () => JSON.parse(await readFile(join(examples, 'example-gym.site.json'), 'utf8'));

test('lists the starter template with 3 tiers', async () => {
  const t = (await listTemplates()).find((x) => x.id === 'starter');
  assert.deepEqual(Object.keys(t.tiers), ['simple', 'medium', 'wow']);
});

test('parseTiers handles all, lists and bad names', () => {
  assert.deepEqual(parseTiers('all'), ['simple', 'medium', 'wow']);
  assert.deepEqual(parseTiers('wow,simple'), ['simple', 'wow']);
  assert.deepEqual(parseTiers(['wow']), ['wow']);
  assert.throws(() => parseTiers('gold'));
});

test('builds all tiers with banner, noindex and no leftovers', async () => {
  const out = await mkdtemp(join(tmpdir(), 'wsb-'));
  const r = await build({ templateId: 'starter', tiers: 'all', site: await example(), assetsDir: examples, outDir: out });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.built, ['simple', 'medium', 'wow']);
  for (const tier of r.built) {
    assert.equal(r.checks[tier].ok, true, `${tier} checks`);
    const html = await readFile(join(out, r.slug, tier, 'index.html'), 'utf8');
    assert.match(html, /<meta name="robots" content="noindex/);
    assert.match(html, /Concept preview/);
    assert.match(html, /Example Gym/);
    assert.match(html, /To be confirmed/); // estimated hours are labelled
    assert.equal((await readdir(join(out, r.slug, tier, 'img'))).length, 3);
  }
  const saved = JSON.parse(await readFile(join(out, r.slug, 'report.json'), 'utf8'));
  assert.ok(saved.built.length === 3);
  assert.equal(saved.expiresAt, '2099-01-01T00:00:00.000Z');
});

test('only wow when asked', async () => {
  const out = await mkdtemp(join(tmpdir(), 'wsb-'));
  const r = await build({ templateId: 'starter', tiers: ['wow'], site: await example(), assetsDir: examples, outDir: out });
  assert.deepEqual(r.built, ['wow']);
  assert.deepEqual(await readdir(join(out, r.slug)).then((d) => d.sort()), ['report.json', 'wow']);
});

test('skips tiers the data cannot fill', async () => {
  const site = await example();
  site.photos = site.photos.slice(0, 2);
  const out = await mkdtemp(join(tmpdir(), 'wsb-'));
  const r = await build({ templateId: 'starter', tiers: 'all', site, assetsDir: examples, outDir: out });
  assert.deepEqual(r.built, ['simple']);
  assert.equal(r.skipped.length, 2);
});

test('escapes HTML in business data', async () => {
  const site = await example();
  site.business.name = 'Bad <script>alert(1)</script> Gym';
  const out = await mkdtemp(join(tmpdir(), 'wsb-'));
  const r = await build({ templateId: 'starter', tiers: 'simple', site, assetsDir: examples, outDir: out });
  const html = await readFile(join(out, r.slug, 'simple', 'index.html'), 'utf8');
  assert.ok(!html.includes('<script>alert(1)</script>'));
});

test('rejects input without a way to contact the business', () => {
  const { errors } = validateSite({ schemaVersion: '0.1', id: 'x', business: { name: 'A', category: 'Gym' } });
  assert.ok(errors.some((e) => e.includes('phone, email or mapsUrl')));
});

test('missing photo files do not count towards a tier', async () => {
  const site = await example();
  site.photos[2].file = 'photos/does-not-exist.jpg';
  const out = await mkdtemp(join(tmpdir(), 'wsb-'));
  const r = await build({ templateId: 'starter', tiers: 'all', site, assetsDir: examples, outDir: out });
  assert.deepEqual(r.built, ['simple']);
  assert.ok(r.warnings.some((w) => w.includes('does-not-exist')));
});
