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
