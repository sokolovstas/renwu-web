import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { SourceTextModule } from 'node:vm';

// Link the emitted ES modules without running browser code. A successful
// compilation and valid hashes cannot catch imports missing from a shared
// CommonJS wrapper, e.g. a named export requested from a default-only module.
async function verifyImports(dir, entry) {
  const shared = new Map(
    entry.shared.map(({ packageName, outFileName }) => [
      packageName,
      join(dir, outFileName),
    ]),
  );
  const modules = new Map();
  function readModule(file) {
    if (!modules.has(file)) {
      modules.set(
        file,
        new SourceTextModule(readFileSync(file, 'utf8'), { identifier: file }),
      );
    }
    return modules.get(file);
  }
  function resolveImport(specifier, from) {
    const file = specifier.startsWith('.')
      ? join(dirname(from.identifier), specifier)
      : shared.get(specifier);
    assert.ok(file, `Cannot resolve ${specifier} from ${from.identifier}`);
    return readModule(file);
  }

  // The shell uses dynamic import for bootstrap. Include lazy chunks too.
  const roots = [
    ...entry.exposes.map((e) => e.outFileName),
    ...entry.shared
      .filter((e) => e.packageName.startsWith('@renwu/'))
      .map((e) => e.outFileName),
    ...readdirSync(dir).filter((f) => /^(?:chunk|main)-[\w-]+\.js$/.test(f)),
  ];
  for (const file of roots) {
    const mod = readModule(join(dir, file));
    if (mod.status === 'unlinked') await mod.link(resolveImport);
  }
}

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
  // A private copy creates a second RwSidebarService without the shell's
  // scroll container. The menu then renders normally but cannot open a pane.
  if (['app', 'boards', 'documents', 'todos'].includes(name)) {
    assert.ok(
      entry.shared.some(
        (item) => item.packageName === '@renwu/app-ui' && item.singleton,
      ),
      name + ' must use the shared @renwu/app-ui singleton',
    );
  }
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
  await verifyImports(dir, entry);
}
console.log(
  `Verified shell, service worker and ${Object.keys(manifest).length} remotes`,
);
