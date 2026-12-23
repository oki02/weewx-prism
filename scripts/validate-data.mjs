// Checks the files rendered by weewx against the JSON schemas in docs/schema.
// Usage: node scripts/validate-data.mjs <output folder>
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const dir = process.argv[2] || 'test/output';
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);

const checks = [
  ['v2/current.json', 'docs/schema/current.schema.json'],
  ['v2/day.json', 'docs/schema/day.schema.json'],
  ['v2/stats.json', 'docs/schema/stats.schema.json'],
  ...['yesterday', 'week', 'month', 'year'].map((n) => [`v2/${n}.json`, 'docs/schema/day.schema.json']),
  ['v2/almanac.json', 'docs/schema/almanac.schema.json'],
  ...(existsSync(join(dir, 'v2/archive')) ? readdirSync(join(dir, 'v2/archive')) : [])
    .filter((f) => f.endsWith('.json')).map((f) => [`v2/archive/${f}`, 'docs/schema/archive.schema.json']),
];

let failed = 0;
const compiled = {};
for (const [file, schemaFile] of checks) {
  const path = join(dir, file);
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    console.error(`✗ ${path}: not valid JSON – ${err.message}`);
    failed++;
    continue;
  }
  const validate = compiled[schemaFile] ??= ajv.compile(JSON.parse(readFileSync(schemaFile, 'utf8')));
  if (validate(data)) {
    console.log(`✓ ${path}`);
  } else {
    failed++;
    console.error(`✗ ${path}`);
    for (const e of validate.errors) console.error(`   ${e.instancePath || '/'} ${e.message}`);
  }
}

// Text files must not contain unresolved Cheetah placeholders or %s from the lang/*.conf texts
for (const file of ['v2/now.md', 'llms.txt']) {
  const text = readFileSync(join(dir, file), 'utf8');
  if (/\$[A-Za-z]|%[sd]/.test(text)) {
    failed++;
    console.error(`✗ ${file}: contains unresolved $ or % placeholders`);
  } else console.log(`✓ ${file}`);
}

process.exit(failed ? 1 : 0);
