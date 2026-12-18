// Checks a site.json against the v0.1 contract (schema/site.schema.json).
// Hand-written so the builder has no dependencies. Returns { errors, warnings }.

export const SCHEMA_VERSION = '0.1';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim() !== '';

export function validateSite(site) {
  const errors = [];
  const warnings = [];
  if (!isObj(site)) return { errors: ['site must be a JSON object'], warnings };

  if (site.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion must be "${SCHEMA_VERSION}" (got ${JSON.stringify(site.schemaVersion)})`);
  }
  if (!isStr(site.id)) errors.push('id is required');

  const b = site.business;
  if (!isObj(b)) {
    errors.push('business is required');
    return { errors, warnings };
  }
  if (!isStr(b.name)) errors.push('business.name is required');
  if (!isStr(b.category)) errors.push('business.category is required');
  if (!isStr(b.phone) && !isStr(b.email) && !isStr(b.mapsUrl)) {
    errors.push('business needs at least one way to reach it: phone, email or mapsUrl');
  }
  if (b.hours != null && (!isObj(b.hours) || !Array.isArray(b.hours.lines))) {
    errors.push('business.hours must be { lines: string[], estimated: boolean }');
  }
  if (b.rating != null && (!isObj(b.rating) || typeof b.rating.value !== 'number')) {
    errors.push('business.rating must be { value: number, count: number }');
  }
  if (!isStr(b.pitch)) warnings.push('business.pitch is empty: a neutral line is used');

  for (const key of ['services', 'reviews', 'photos']) {
    if (site[key] != null && !Array.isArray(site[key])) errors.push(`${key} must be an array`);
  }
  (site.photos ?? []).forEach((p, i) => {
    if (!isStr(p?.file)) errors.push(`photos[${i}].file is required`);
  });
  (site.reviews ?? []).forEach((r, i) => {
    if (!isStr(r?.text)) errors.push(`reviews[${i}].text is required`);
    if (typeof r?.stars !== 'number') errors.push(`reviews[${i}].stars must be a number`);
  });
  (site.services ?? []).forEach((s, i) => {
    if (!isStr(s?.name)) errors.push(`services[${i}].name is required`);
  });

  const ma = site.mainAction;
  if (ma != null) {
    const kinds = ['call', 'whatsapp', 'message', 'booking', 'directions', 'email'];
    if (!isObj(ma) || !kinds.includes(ma.kind) || !isStr(ma.url)) {
      errors.push(`mainAction must be { kind: ${kinds.join('|')}, label, url }`);
    }
  }
  if (site.preview?.expiresAt != null && Number.isNaN(Date.parse(site.preview.expiresAt))) {
    errors.push('preview.expiresAt must be an ISO date');
  }
  return { errors, warnings };
}

/** Checks the per-tier minimums from template.json. Returns a reason string or null. */
export function tierShortfall(site, requires = {}) {
  const photos = site.photos?.length ?? 0;
  const reviews = site.reviews?.length ?? 0;
  const services = site.services?.length ?? 0;
  if (requires.photos && photos < requires.photos) return `needs ${requires.photos} photos, has ${photos}`;
  if (requires.reviews && reviews < requires.reviews) return `needs ${requires.reviews} reviews, has ${reviews}`;
  if (requires.services && services < requires.services) return `needs ${requires.services} services, has ${services}`;
  return null;
}
