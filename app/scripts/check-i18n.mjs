// Fails if any language file is missing a key that en.json has (or has extras).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = new URL('../src/i18n/', import.meta.url).pathname;
const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) =>
    k === '_review' ? [] : typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`],
  );
const norm = (k) => k.replace(/_(one|other|zero|two|few|many)$/, '');
const load = (f) => new Set(flat(JSON.parse(readFileSync(join(dir, f), 'utf8'))).map(norm));

const en = load('en.json');
let bad = 0;
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'en.json')) {
  const keys = load(f);
  const missing = [...en].filter((k) => !keys.has(k));
  const extra = [...keys].filter((k) => !en.has(k));
  if (missing.length || extra.length) {
    bad++;
    console.log(`${f}: missing ${missing.join(', ') || '-'} | extra ${extra.join(', ') || '-'}`);
  }
}
console.log(bad ? `✕ ${bad} file(s) out of sync` : `✓ all languages have all ${en.size} keys`);
process.exit(bad ? 1 : 0);
