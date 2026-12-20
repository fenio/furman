import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { compileModule } from 'svelte/compiler';

const data = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const noops = names => data(names.split(' ').map(name => `export const ${name}=async()=>null;`).join(''));
const load = (file, dependencies) => {
  const source = stripTypeScriptTypes(readFileSync(new URL(`../src/lib/state/${file}.svelte.ts`, import.meta.url), 'utf8'));
  return data(compileModule(source, { generate: 'client', filename: `${file}.svelte.js` }).js.code
    .replace(/from (['"])([^'"]+)\1/g, (_, quote, name) => {
      const resolved = dependencies[name] ?? (name.startsWith('svelte') ? import.meta.resolve(name) : null);
      assert.ok(resolved, `Unmapped import: ${name}`);
      return `from ${JSON.stringify(resolved)}`;
    }));
};

/** Files are a set of paths; moving renames them, as the backend does. */
const fixture = { files: new Set(), moves: [] };
globalThis.__moveUndo = fixture;
globalThis.window = new EventTarget();
const name = path => path.split('/').pop();
const join = (dir, path) => `${dir.replace(/\/+$/, '')}/${name(path)}`;
fixture.conflicts = async (sources, dest) => sources.filter(path => fixture.files.has(join(dest, path)));
fixture.move = async (id, sources, dest) => {
  fixture.moves.push([sources, dest]);
  for (const path of sources) { fixture.files.delete(path); fixture.files.add(join(dest, path)); }
  return null;
};

const operations = load('operations', {});
const { operationsState } = await import(operations);
const { transfersState } = await import(load('transfers', {
  '#lib/services/tauri.js': data(`const f=globalThis.__moveUndo;export const checkConflicts=(...a)=>f.conflicts(...a);export const moveFiles=(...a)=>f.move(...a);export const createArchive=async(id,sources,path,level,password)=>{f.archived=[sources,path,level,password];};` + ['cancelFileOperation', 'pauseFileOperation', 'copyFiles', 'deleteFiles', 'extractArchive', 'createTempDir', 'cleanupTempPath'].map(n => `export const ${n}=async()=>null;`).join('')),
  '#lib/services/s3.js': noops('s3Download s3Upload s3CopyObjects s3DeleteObjects s3UploadEncrypted'),
  '#lib/services/sftp.js': noops('sftpDownload sftpUpload sftpDelete'),
  '#lib/utils/format.js': data('export const formatSize=String;'),
  '#lib/utils/error-report.js': data('export const errorText=String;'),
  '#lib/state/app.svelte.js': data('export const appState={modal:"none",showAlert(){}};'),
  '#lib/state/status.svelte.js': data('export const statusState={setMessage(){}};'),
  '#lib/state/operations.svelte.js': operations,
}));

const settled = async () => { while (transfersState.hasActive) await new Promise(resolve => setTimeout(resolve)); };
const move = async (sources, destination, type = 'move') => {
  transfersState.enqueue({ id: `t${Math.random()}`, type, sources, destination, srcBackend: 'local', destBackend: 'local' });
  await settled();
};
const reset = files => { fixture.files = new Set(files); fixture.moves = []; operationsState.history = []; operationsState.dismissToast(); };

test('undo moves files back to each folder they came from, and is not itself undoable', async () => {
  reset(['/a/one', '/b/two', '/top']);
  await move(['/a/one', '/b/two', '/top'], '/dst/');
  assert.deepEqual([...fixture.files].sort(), ['/dst/one', '/dst/top', '/dst/two']);

  const op = operationsState.undo();
  assert.deepEqual(await transfersState.undoMove(op), []);
  await settled();
  assert.deepEqual([...fixture.files].sort(), ['/a/one', '/b/two', '/top']);
  assert.equal(operationsState.lastUndoable, undefined);
  operationsState.dismissToast();
});

test('moves that replaced something and copies are not offered for undo', async () => {
  reset(['/a/one', '/dst/one']);
  await move(['/a/one'], '/dst');
  assert.equal(fixture.moves.length, 1);
  await move(['/dst/one'], '/c', 'copy');
  assert.equal(operationsState.history.length, 0);
});

test('undo moves nothing when an original name is taken again', async () => {
  reset(['/a/one', '/b/two']);
  await move(['/a/one', '/b/two'], '/dst');
  fixture.files.add('/b/two');
  fixture.moves = [];

  assert.deepEqual(await transfersState.undoMove(operationsState.lastUndoable), ['/b/two']);
  assert.equal(fixture.moves.length, 0);
  operationsState.dismissToast();
});

test('an archive is created inside the chosen folder, including the root', async () => {
  for (const [destination, expected] of [['/work', '/work/a.zip'], ['/', '/a.zip']]) {
    transfersState.enqueue({ id: `a${destination}`, type: 'archive', sources: ['/work/a'], destination, archiveName: 'a.zip', archiveLevel: 9, encryptionPassword: 'pw', srcBackend: 'local', destBackend: 'local' });
    await settled();
    assert.deepEqual(JSON.parse(JSON.stringify(fixture.archived)), [['/work/a'], expected, 9, 'pw']);
  }
});
