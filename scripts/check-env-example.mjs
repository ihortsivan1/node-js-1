#!/usr/bin/env node
/**
 * Verifies .env.example contains every variable from envSchema (and no extras).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

const ENV_VAR_NAMES = [
  'NODE_ENV',
  'PORT',
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_NAME',
  'DB_PASSWORD_FILE',
];

const examplePath = path.join(root, '.env.example');
const content = fs.readFileSync(examplePath, 'utf8');

const keysInExample = [
  ...content.matchAll(/^([A-Z][A-Z0-9_]*)=/gm),
].map((match) => match[1]);

const missing = ENV_VAR_NAMES.filter((key) => !keysInExample.includes(key));
const extra = keysInExample.filter((key) => !ENV_VAR_NAMES.includes(key));

if (missing.length > 0 || extra.length > 0) {
  if (missing.length > 0) {
    console.error('Missing in .env.example:', missing.join(', '));
  }
  if (extra.length > 0) {
    console.error('Extra keys in .env.example (not in schema):', extra.join(', '));
  }
  process.exit(1);
}

console.log('.env.example is in sync with env schema');
process.exit(0);
