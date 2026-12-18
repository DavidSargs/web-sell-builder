// Starter template entry. The builder calls render() once per tier.
// Returns the page parts; the builder adds the preview banner, noindex and file writing.
import * as s from './sections.js';
import { css, WOW_JS } from './styles.js';

export function render(site, tier, ctx, template) {
  const v = s.view(site, ctx, template);
  let body;
  if (tier === 'simple') {
    body = [s.header(v), s.hero(v), s.services(v), s.hoursBlock(v), s.contact(v), s.footer(v)];
  } else if (tier === 'medium') {
    body = [s.header(v, { nav: true }), s.hero(v), s.stats(v), s.services(v), s.gallery(v), s.reviews(v), s.hoursBlock(v), s.contactMap(v), s.footer(v)];
  } else if (tier === 'wow') {
    body = [s.header(v, { nav: true }), s.heroFullbleed(v), s.stats(v, { animated: true }), s.services(v), s.gallery(v), s.reviews(v), s.hoursBlock(v), s.contactMap(v), s.footer(v), s.stickyBar(v)];
  } else {
    throw new Error(`starter: unknown tier ${tier}`);
  }
  return {
    lang: v.lang,
    title: `${v.name} · ${v.category}`,
    description: v.pitch,
    body: body.filter(Boolean).join('\n'),
    css: css(v, tier),
    js: tier === 'wow' ? WOW_JS : '',
  };
}
