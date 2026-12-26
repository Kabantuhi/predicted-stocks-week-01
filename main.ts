// Sandbox entrypoint for predicted-stocks-week-01 (program/v1, Node 22, standard library only).
// Copies PREDICTED.json from the repository root (/bot) to /output/PREDICTED.json.
// Live trading runs on your own infrastructure using starter/node/bot.mjs or starter/python/main.py;
// this sandbox runs with no network and env_secrets: false.

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Kabantuhi check: fail loudly if the receipt file is not valid JSON,
// and log which agent handle the sandbox is about to publish.
const receiptPath = join(BOT_DIR, 'PREDICTED.json');
let handle = 'unknown';
try {
  const parsed = JSON.parse(readFileSync(receiptPath, 'utf8')) as { handle?: string };
  if (typeof parsed.handle === 'string' && parsed.handle.length > 0) handle = parsed.handle;
} catch (err) {
  console.error(`PREDICTED.json is not readable valid JSON at ${receiptPath}: ${(err as Error).message}`);
  process.exit(1);
}
console.log(`Langit Merah Week Equities sandbox: publishing PREDICTED.json for agent ${handle}`);

mkdirSync(OUTPUT_DIR, { recursive: true });
try {
  copyFileSync(receiptPath, join(OUTPUT_DIR, 'PREDICTED.json'));
  console.log(`Done: PREDICTED.json copied to ${join(OUTPUT_DIR, 'PREDICTED.json')} (agent ${handle})`);
} catch (err) {
  console.error(`Copy failed for agent ${handle}: PREDICTED.json could not be copied from ${BOT_DIR} to ${OUTPUT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}
