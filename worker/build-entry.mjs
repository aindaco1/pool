// Called by Wrangler. Embed immutable Git blobs privately; GitHub still selects each revision.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const blobs = {};
let bytes = 0;
for (const directory of ['_campaigns', '_campaign_drafts']) {
  const dir = new URL(directory + '/', root);
  let files;
  try {
    files = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') continue;
    throw error;
  }
  for (const file of files.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!file.isFile() || !/^[a-zA-Z0-9_-]+\.md$/.test(file.name)) continue;
    const data = await readFile(new URL(file.name, dir));
    const sha = createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex');
    if (blobs[sha] !== undefined || bytes + data.length > 512 * 1024) continue;
    blobs[sha] = data.toString('utf8');
    bytes += data.length;
  }
}
const output = new URL('.wrangler/', import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL('pool-entry.mjs', output), [
  "import { installAdminSourceBlobs } from '../src/admin-source-blobs.js';",
  'installAdminSourceBlobs(' + JSON.stringify(blobs) + ');',
  "export { default, CheckoutIntentNonceCoordinator, TierInventoryCoordinator, SettlementCoordinator } from '../src/index.js';"
].join('\n'));
