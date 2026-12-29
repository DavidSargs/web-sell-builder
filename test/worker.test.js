import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../host/worker.js';

// Like Cloudflare: what comes out of the edge cache carries Cloudflare's own time, not ours
function setup(expiresAt) {
  const kept = new Map();
  globalThis.caches = { default: {
    match: async (r) => { const h = kept.get(r.url); return h && new Response(h.body, { headers: { ...h.headers, 'Cache-Control': 'public, max-age=14400' } }); },
    put: async (r, res) => { kept.set(r.url, { body: await res.text(), headers: Object.fromEntries(res.headers) }); },
    delete: async (r) => kept.delete(r.url),
  } };
  const files = new Map();
  const add = (uploadedAt = '', html = '<h1>Hi</h1>') => { files.set('a-1/meta.json', JSON.stringify({ slug: 'a-1', tiers: ['medium'], defaultTier: 'medium', expiresAt, uploadedAt })); files.set('a-1/medium/index.html', html); files.set('a-1/medium/styles.css', 'a{}'); };
  const env = { PREVIEW_DOMAIN: 'studio.site', PREVIEWS: { get: async (k) => (files.has(k) ? { body: files.get(k), httpEtag: '"1"', json: async () => JSON.parse(files.get(k)) } : null) } };
  const get = async (path, method = 'GET') => { const jobs = []; const r = await worker.fetch(new Request(`https://a-1.studio.site${path}`, { method }), env, { waitUntil: (p) => jobs.push(p) }); await Promise.all(jobs); return r; };
  return { kept, add, get };
}
const soon = (s) => new Date(Date.now() + s * 1000).toISOString();

test('the browser asks for a page every time, also when it comes from the edge cache', async () => {
  const t = setup(soon(1e6)); t.add();
  for (let i = 0; i < 2; i++) {
    const r = await t.get('/medium/');
    assert.deepEqual([r.status, r.headers.get('Cache-Control'), await r.text()], [200, 'no-cache', '<h1>Hi</h1>']);
    assert.match(r.headers.get('X-Robots-Tag'), /noindex/);
    assert.equal((await t.get('/medium/styles.css')).headers.get('Cache-Control'), 'public, max-age=86400');
  }
  assert.equal([...t.kept].find(([k]) => k.endsWith('medium/index.html'))[1].headers['cache-control'], 'public, max-age=300');
  assert.equal(await (await t.get('/medium/', 'HEAD')).text(), '');
});

test('nothing is kept past the end date', async () => {
  const t = setup(soon(100)); t.add();
  for (let i = 0; i < 2; i++) assert.ok(Number((await t.get('/medium/styles.css')).headers.get('Cache-Control').match(/max-age=(\d+)/)[1]) <= 100);
});

test('a preview that goes online after somebody opened the link works at once', async () => {
  const t = setup(soon(1e6));
  assert.equal((await t.get('/medium/')).status, 404);
  t.add();
  assert.equal((await t.get('/medium/')).status, 200);
});

test('a new version is never mixed with files of the one before', async () => {
  const t = setup(soon(1e6)); t.add('one');
  assert.match(await (await t.get('/medium/')).text(), /Hi/);
  t.add('two', '<h1>New</h1>');
  // The few seconds of meta.json are over
  for (const k of t.kept.keys()) if (k.includes('meta.internal')) t.kept.delete(k);
  assert.match(await (await t.get('/medium/')).text(), /New/);
});
