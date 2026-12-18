import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMeta, previewLink, parseArgs } from '../host/upload.js';

const now = new Date('2026-12-18T00:00:00Z');

test('meta uses report expiresAt and prefers medium as default tier', () => {
  const m = makeMeta({ slug: 'a-1', name: 'A', built: ['wow', 'simple', 'medium'], expiresAt: '2027-01-10T00:00:00Z' }, { now });
  assert.deepEqual(m.tiers, ['simple', 'medium', 'wow']);
  assert.equal(m.defaultTier, 'medium');
  assert.equal(m.expiresAt, '2027-01-10T00:00:00Z');
});

test('meta falls back to now + days, and to the first built tier', () => {
  const m = makeMeta({ slug: 'a-1', built: ['wow'], expiresAt: null }, { now, days: 30 });
  assert.equal(m.defaultTier, 'wow');
  assert.equal(m.expiresAt, '2027-01-17T00:00:00.000Z');
  assert.equal(makeMeta({ slug: 'a-1', built: [] }, { now }), null);
});

test('links: subdomain with a domain, path mode without', () => {
  assert.equal(previewLink({ domain: 'studio.site', slug: 'a-1', tier: 'wow' }), 'https://a-1.studio.site/wow/');
  assert.equal(previewLink({ hostUrl: 'https://x.workers.dev/', slug: 'a-1', tier: 'wow' }), 'https://x.workers.dev/a-1/wow/');
});

test('args', () => {
  const o = parseArgs(['--out', 'o', '--slug', 's', '--days', '7']);
  assert.equal(o.out, 'o'); assert.deepEqual(o.slugs, ['s']); assert.equal(o.days, 7);
  assert.throws(() => parseArgs(['--nope']));
});

test('uploadPreview sends every file, then meta.json last, and returns links', async () => {
  const { createServer } = await import('node:http');
  const { mkdtemp } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { readFile } = await import('node:fs/promises');
  const { build } = await import('../src/index.js');
  const { uploadPreview } = await import('../host/upload.js');
  const examples = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples');
  const site = JSON.parse(await readFile(join(examples, 'example-gym.site.json'), 'utf8'));
  const out = await mkdtemp(join(tmpdir(), 'wsb-up-'));
  const r = await build({ templateId: 'starter', tiers: ['medium'], site, assetsDir: examples, outDir: out });
  const seen = [];
  const srv = createServer((req, res) => {
    seen.push(`${req.method} ${req.url} ${req.headers.authorization}`);
    req.resume();
    req.on('end', () => { res.setHeader('Content-Type', 'application/json'); res.end('{"ok":true}'); });
  });
  await new Promise((ok) => srv.listen(0, ok));
  const hostUrl = `http://127.0.0.1:${srv.address().port}`;
  try {
    const up = await uploadPreview({ outDir: out, slug: r.slug, hostUrl, token: 't0k' });
    assert.equal(up.links.medium, `${hostUrl}/${r.slug}/medium/`);
    assert.equal(up.expiresAt, '2099-01-01T00:00:00.000Z');
    assert.ok(seen.every((s) => s.endsWith('Bearer t0k')));
    assert.ok(seen.at(-1).includes(`/_admin/object/${r.slug}/meta.json`));
    assert.ok(!seen.some((s) => s.includes('robots.txt') || s.includes('_headers')));
    assert.ok(seen.some((s) => s.includes('/medium/index.html')));
  } finally {
    srv.close();
  }
});
