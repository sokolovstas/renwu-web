import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const output = 'dist/apps';
const shell = join(output, 'app/browser');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const manifest = json(join(shell, 'assets/federation.manifest.json'));
assert.deepEqual(
  manifest,
  json('apps/app/src/assets.production/federation.manifest.json'),
);
assert.match(
  readFileSync(join(shell, 'index.html'), 'utf8'),
  /<base href="\/app\/"\s*\/?>/,
);

// Angular rejects an update when any file changes after ngsw.json is generated.
const worker = json(join(shell, 'ngsw.json'));
assert.equal(worker.index, '/app/index.html');
assert.ok(worker.hashTable[worker.index]);
for (const [url, digest] of Object.entries(worker.hashTable)) {
  assert.ok(url.startsWith('/app/'), url);
  const contents = readFileSync(join(shell, url.slice('/app/'.length)));
  assert.equal(createHash('sha1').update(contents).digest('hex'), digest, url);
}

// Native federation emits additional bundles outside Angular's hash table.
for (const name of ['app', ...Object.keys(manifest)]) {
  const dir = join(output, name, 'browser');
  const entry = json(join(dir, 'remoteEntry.json'));
  assert.equal(entry.name, name);
  if (name !== 'app') {
    assert.equal(
      manifest[name],
      `/app/modules/${name}/browser/remoteEntry.json`,
    );
    assert.ok(
      entry.exposes.some((item) => item.key === './routes'),
      name,
    );
  }
  // Side-effect-free shared secondary entry points can tree-shake to zero bytes.
  for (const { outFileName } of entry.shared) {
    const file = join(dir, outFileName);
    assert.ok(statSync(file).isFile(), file);
  }
  for (const { outFileName } of entry.exposes) {
    const file = join(dir, outFileName);
    assert.ok(statSync(file).size, file);
  }
}
console.log(
  `Verified shell, service worker and ${Object.keys(manifest).length} remotes`,
);
