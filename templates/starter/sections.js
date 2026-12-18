// Page sections for the starter template. Each takes the view model (see view()) and returns HTML.
import { esc, safeUrl, textOn, initials } from '../../src/util.js';

const ACTION_DEFAULT_LABEL = {
  call: 'Call us',
  whatsapp: 'Message us on WhatsApp',
  message: 'Message us',
  booking: 'Book now',
  directions: 'Get directions',
  email: 'Email us',
};

/** Builds the data the sections use from site.json. ctx.photoSrc maps photo index → relative file path. */
export function view(site, ctx, template) {
  const b = site.business;
  const colors = site.brand?.colors ?? template.defaultColors;
  const primary = colors.primary ?? template.defaultColors.primary;
  const accent = colors.accent ?? template.defaultColors.accent;
  const action = mainAction(site);
  const photos = (site.photos ?? []).map((p, i) => ({ ...p, src: ctx.photoSrc[i] })).filter((p) => p.src);
  return {
    site,
    b,
    name: b.name,
    category: b.category,
    pitch: b.pitch?.trim() || `${b.category} · ${shortArea(b.address)}`.replace(/ · $/, ''),
    primary,
    onPrimary: textOn(primary),
    accent,
    onAccent: textOn(accent),
    logo: ctx.logoSrc,
    action,
    photos,
    hero: photos[0] ?? null,
    services: site.services ?? [],
    reviews: (site.reviews ?? []).filter((r) => r.stars >= 4),
    hours: b.hours,
    rating: b.rating,
    lang: site.language || 'en',
  };
}

function shortArea(address) {
  if (!address) return '';
  const parts = String(address).split(',').map((s) => s.trim());
  return parts.length > 2 ? parts[parts.length - 2].replace(/^Kabupaten\s+/i, '') : '';
}

/** mainAction from the data, or the best one we can make: booking > call > email > directions. */
export function mainAction(site) {
  const b = site.business;
  const given = site.mainAction;
  if (given?.url) return { kind: given.kind, label: given.label || ACTION_DEFAULT_LABEL[given.kind], url: given.url };
  if (b.bookingLink) return { kind: 'booking', label: ACTION_DEFAULT_LABEL.booking, url: b.bookingLink };
  if (b.phone) return { kind: 'call', label: ACTION_DEFAULT_LABEL.call, url: `tel:${b.phone.replace(/[^+\d]/g, '')}` };
  if (b.email) return { kind: 'email', label: ACTION_DEFAULT_LABEL.email, url: `mailto:${b.email}` };
  return { kind: 'directions', label: ACTION_DEFAULT_LABEL.directions, url: b.mapsUrl };
}

const actionAttrs = (a) =>
  /^https?:/i.test(a.url) ? ' target="_blank" rel="noopener"' : '';

export const button = (v, cls = 'btn') =>
  `<a class="${cls}" href="${esc(safeUrl(v.action.url))}"${actionAttrs(v.action)}>${esc(v.action.label)}</a>`;

const brandMark = (v) =>
  v.logo
    ? `<img class="logo" src="${esc(v.logo)}" alt="${esc(v.name)} logo" height="40">`
    : `<span class="wordmark" aria-hidden="true">${esc(initials(v.name))}</span>`;

export function header(v, { nav = false } = {}) {
  const links = nav
    ? `<nav class="nav"><a href="#services">Services</a>${v.photos.length > 1 ? '<a href="#gallery">Gallery</a>' : ''}${v.reviews.length ? '<a href="#reviews">Reviews</a>' : ''}<a href="#contact">Contact</a></nav>`
    : '';
  return `<header class="site-header"><div class="wrap row">
  <a class="brand" href="#top">${brandMark(v)}<span class="brand-name">${esc(v.name)}</span></a>
  ${links}${button(v, 'btn btn-small')}
</div></header>`;
}

const photoImg = (p, { eager = false, cls = '' } = {}) =>
  p
    ? `<img${cls ? ` class="${cls}"` : ''} src="${esc(p.src)}" alt="${esc(p.slot || '')}"${p.widthPx ? ` width="${p.widthPx}" height="${p.heightPx}"` : ''} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
    : '';

const credit = (p) =>
  p?.credit
    ? `<span class="credit">Photo: ${p.creditUrl ? `<a href="${esc(safeUrl(p.creditUrl))}" target="_blank" rel="noopener nofollow">${esc(p.credit)}</a>` : esc(p.credit)}</span>`
    : '';

export function hero(v) {
  return `<section class="hero" id="top"><div class="wrap hero-grid">
  <div><p class="eyebrow">${esc(v.category)}</p><h1>${esc(v.name)}</h1><p class="lead">${esc(v.pitch)}</p>${button(v)}</div>
  <figure class="hero-media">${photoImg(v.hero, { eager: true })}${credit(v.hero)}</figure>
</div></section>`;
}

export function heroFullbleed(v) {
  return `<section class="hero-full" id="top">
  ${photoImg(v.hero, { eager: true, cls: 'hero-bg' })}
  <div class="hero-shade"></div>
  <div class="wrap hero-copy reveal"><p class="eyebrow">${esc(v.category)}</p><h1>${esc(v.name)}</h1><p class="lead">${esc(v.pitch)}</p>${button(v)}${v.rating ? `<p class="hero-rating">★ ${esc(v.rating.value)} on Google · ${esc(v.rating.count)} reviews</p>` : ''}</div>
  ${credit(v.hero)}
</section>`;
}

export function stats(v, { animated = false } = {}) {
  const items = [];
  if (v.rating) {
    items.push([v.rating.value, 'Google rating', 1]);
    items.push([v.rating.count, 'Google reviews', 0]);
  }
  if (v.services.length) items.push([v.services.length, 'Services', 0]);
  if (!items.length) return '';
  const cells = items
    .map(([n, label, dec]) =>
      `<div class="stat"><span class="stat-n"${animated ? ` data-count="${esc(n)}" data-dec="${dec}"` : ''}>${esc(n)}</span><span class="stat-l">${esc(label)}</span></div>`)
    .join('');
  return `<section class="stats"><div class="wrap stats-row${animated ? ' reveal' : ''}">${cells}</div></section>`;
}

export function services(v) {
  if (!v.services.length) return '';
  const items = v.services
    .map((s) => `<li class="card${s.description ? '' : ' card-short'}"><h3>${esc(s.name)}</h3>${s.description ? `<p>${esc(s.description)}</p>` : ''}${s.price ? `<p class="price">${esc(s.price)}</p>` : ''}</li>`)
    .join('');
  return `<section class="section" id="services"><div class="wrap"><h2>What we offer</h2><ul class="cards reveal">${items}</ul></div></section>`;
}

export function gallery(v) {
  const rest = v.photos.slice(1);
  if (!rest.length) return '';
  const items = rest.map((p) => `<figure>${photoImg(p)}${credit(p)}</figure>`).join('');
  return `<section class="section" id="gallery"><div class="wrap"><h2>Take a look inside</h2><div class="gallery reveal">${items}</div></div></section>`;
}

export function reviews(v) {
  if (!v.reviews.length) return '';
  const items = v.reviews
    .map((r) => `<li class="review"><p class="stars" aria-label="${esc(r.stars)} out of 5">${'★'.repeat(Math.round(r.stars))}</p><blockquote>${esc(clip(r.text, 320))}</blockquote><p class="who">${esc(r.firstName || 'Google user')}${r.when ? ` · ${esc(r.when)}` : ''} · Google review</p></li>`)
    .join('');
  const avg = v.rating ? `<p class="muted">★ ${esc(v.rating.value)} average from ${esc(v.rating.count)} Google reviews</p>` : '';
  return `<section class="section alt" id="reviews"><div class="wrap"><h2>What people say</h2>${avg}<ul class="reviews reveal">${items}</ul></div></section>`;
}

function clip(text, max) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max).replace(/\s\S*$/, '')}…` : t;
}

export function hoursBlock(v) {
  if (!v.hours?.lines?.length) return '';
  const rows = v.hours.lines
    .map((line) => {
      const i = line.indexOf(':');
      return i > 0 ? `<tr><th>${esc(line.slice(0, i))}</th><td>${esc(line.slice(i + 1).trim())}</td></tr>` : `<tr><td colspan="2">${esc(line)}</td></tr>`;
    })
    .join('');
  const note = v.hours.estimated ? '<p class="muted">Usual hours for this kind of business. To be confirmed.</p>' : '';
  return `<section class="section" id="hours"><div class="wrap narrow"><h2>Opening hours</h2><table class="hours">${rows}</table>${note}</div></section>`;
}

function contactList(v) {
  const b = v.b;
  const rows = [];
  if (b.address) rows.push(`<li><span>Address</span>${b.mapsUrl ? `<a href="${esc(safeUrl(b.mapsUrl))}" target="_blank" rel="noopener">${esc(b.address)}</a>` : esc(b.address)}</li>`);
  if (b.phone) rows.push(`<li><span>Phone</span><a href="tel:${esc(b.phone.replace(/[^+\d]/g, ''))}">${esc(b.phone)}</a></li>`);
  if (b.email) rows.push(`<li><span>Email</span><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></li>`);
  for (const s of b.socials ?? []) {
    const url = safeUrl(s.url);
    if (url) rows.push(`<li><span>${esc(cap(s.kind))}</span><a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a></li>`);
  }
  return `<ul class="contact-list">${rows.join('')}</ul>`;
}

const cap = (s) => String(s ?? '').charAt(0).toUpperCase() + String(s ?? '').slice(1);

export function contact(v) {
  return `<section class="section alt" id="contact"><div class="wrap narrow"><h2>Visit us</h2>${contactList(v)}${button(v)}</div></section>`;
}

export function contactMap(v) {
  const loc = v.b.location;
  // The map loads only when it scrolls into view (loading="lazy"), so it doesn't slow the page.
  const map = loc
    ? `<iframe class="map" title="Map" loading="lazy" referrerpolicy="no-referrer" src="https://maps.google.com/maps?q=${encodeURIComponent(`${loc.lat},${loc.lng}`)}&z=16&output=embed"></iframe>`
    : '';
  return `<section class="section alt" id="contact"><div class="wrap contact-grid"><div><h2>Visit us</h2>${contactList(v)}${button(v)}</div>${map}</div></section>`;
}

export function stickyBar(v) {
  return `<div class="sticky-bar">${button(v, 'btn btn-block')}</div>`;
}

export function footer(v) {
  return `<footer class="site-footer"><div class="wrap"><p>© ${new Date().getFullYear()} ${esc(v.name)}</p></div></footer>`;
}
