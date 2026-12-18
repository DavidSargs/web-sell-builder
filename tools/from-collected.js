#!/usr/bin/env node
// Converts web-sell-hub step 2 output (data/runs/<run>/collected.json) into builder input (site.json, schema 0.1).
// Temporary helper for testing: this mapping will live in web-sell-hub's step 3.
//   node tools/from-collected.js <collected.json> [--days 30] [--only complete] > sites.json
// Photo paths stay relative to the run folder, so pass --assets <run folder> to the builder.
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { days: { type: 'string', default: '30' }, only: { type: 'string' } },
});
if (!positionals[0]) {
  console.error('Usage: node tools/from-collected.js <collected.json> [--days 30] [--only complete]');
  process.exit(2);
}
const data = JSON.parse(await readFile(positionals[0], 'utf8'));
const expiresAt = new Date(Date.now() + Number(values.days) * 86400000).toISOString();
const v = (f) => (f && typeof f === 'object' && 'value' in f ? f.value : f ?? null);

export function toSite(b) {
  // step 2 mainAction: { kind: book|call|write, channel, href, label }
  const colors = b.brandColors ?? b.colors ?? null;
  const CH = { booking: 'booking', whatsapp: 'whatsapp', phone: 'call', email: 'email', instagram: 'message', facebook: 'message' };
  const m = b.mainAction;
  const main = m?.href ? { kind: CH[m.channel] ?? 'call', url: m.href, label: m.label ?? null } : null;
  return {
    schemaVersion: '0.1',
    id: b.id,
    language: b.language || 'en',
    business: {
      name: b.name,
      category: v(b.category) || 'Business',
      pitch: v(b.pitch) || null,
      address: v(b.address),
      phone: v(b.phone),
      email: v(b.email),
      website: v(b.website),
      mapsUrl: b.mapsUrl ?? null,
      location: v(b.location),
      hours: b.hours ? { lines: b.hours.lines ?? [], estimated: !!b.hours.estimated } : null,
      rating: b.rating ? { value: b.rating.value, count: b.rating.count } : null,
      socials: (b.socials ?? []).map((s) => ({ kind: s.kind, url: s.url })),
      bookingLink: v(b.bookingLink),
    },
    mainAction: main,
    brand: {
      logo: b.logoFile ?? null,
      colors: colors?.primary ? { primary: colors.primary, accent: colors.accent ?? null } : null,
    },
    services: (b.services ?? []).map((s) => ({ name: s.name, price: s.price ?? null, description: s.description ?? null })),
    reviews: (b.reviews ?? []).map((r) => ({ firstName: r.firstName, stars: r.stars, text: r.text, when: r.when ?? null })),
    photos: (b.photos ?? []).map((p) => ({
      file: p.file, slot: p.slot ?? null, credit: p.credit ?? null, creditUrl: p.creditUrl ?? null,
      widthPx: p.widthPx ?? null, heightPx: p.heightPx ?? null,
    })),
    preview: { expiresAt },
  };
}

const list = data.businesses.filter((b) => !values.only || b.status === values.only);
console.log(JSON.stringify(list.map(toSite), null, 2));
