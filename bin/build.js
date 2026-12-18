#!/usr/bin/env node
// CLI:
//   web-sell-build --list
//   web-sell-build --template starter --tiers medium        --data site.json  --out ./out
//   web-sell-build --template starter --tiers all           --data sites.json --assets ./run --out ./out
//   web-sell-build --template starter --tiers simple,wow    --data site.json  --out ./out --studio "Studio name"
// --data may hold one site object or an array of sites. --assets defaults to the folder of the data file.
// Prints one JSON line per business, then a summary. Exit code 1 if any business had input errors.
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build, listTemplates, parseTiers } from '../src/index.js';

const { values } = parseArgs({
  options: {
    list: { type: 'boolean' },
    template: { type: 'string' },
    tiers: { type: 'string', default: 'medium' },
    data: { type: 'string' },
    assets: { type: 'string' },
    out: { type: 'string', default: 'out' },
    studio: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (values.help || (!values.list && (!values.template || !values.data))) {
  console.log('Usage: web-sell-build --list\n       web-sell-build --template <id> --tiers simple|medium|wow|all|a,b --data <site.json> [--assets <dir>] [--out <dir>] [--studio <name>]');
  process.exit(values.help ? 0 : 2);
}

if (values.list) {
  console.log(JSON.stringify(await listTemplates(), null, 2));
  process.exit(0);
}

const tiers = parseTiers(values.tiers);
const dataPath = resolve(values.data);
const parsed = JSON.parse(await readFile(dataPath, 'utf8'));
const sites = Array.isArray(parsed) ? parsed : [parsed];
const assetsDir = resolve(values.assets ?? dirname(dataPath));
const outDir = resolve(values.out);

let failed = 0;
const totals = { businesses: sites.length, pages: 0, skipped: 0, checkFailures: 0 };
for (const site of sites) {
  const r = await build({ templateId: values.template, tiers, site, assetsDir, outDir, studioName: values.studio });
  if (r.errors.length) failed++;
  totals.pages += r.built.length;
  totals.skipped += r.skipped.length;
  totals.checkFailures += Object.values(r.checks).filter((c) => !c.ok).length;
  console.log(JSON.stringify({ slug: r.slug, name: r.name, built: r.built, skipped: r.skipped, errors: r.errors, warnings: r.warnings.length }));
}
console.log(JSON.stringify({ summary: { ...totals, inputErrors: failed, outDir } }));
process.exit(failed ? 1 : 0);
