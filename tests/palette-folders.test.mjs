import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { searchPalette } from '../src/lib/utils/palette-search.ts';
import { folderVisits } from '../src/lib/state/folder-visits.ts';

const store = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } });
const DAY = 86_400_000;

test('palette lists only commands until typing, then the best name matches before path matches', () => {
  const commands = [{ label: 'Undo last operation' }, { label: 'Toggle sidebar' }];
  const folders = [
    { label: 'src', detail: '/work/downloader/src' },
    { label: 'old-downloads', detail: '/old-downloads' },
    { label: 'Downloads', detail: '/home/Downloads' },
  ];
  const labels = query => searchPalette(commands, folders, query).map(item => item.label);
  assert.deepEqual(labels(' '), ['Undo last operation', 'Toggle sidebar']);
  assert.deepEqual(labels('Down'), ['Downloads', 'old-downloads', 'src']);
  assert.deepEqual(labels('undo'), ['Undo last operation']);
  assert.deepEqual(labels('nothing'), []);
});

test('folder visits rank by use and age, stay bounded, and survive bad data', () => {
  store.set('folder-visits', 'not json');
  assert.deepEqual(folderVisits.list(), []);
  const now = 1000 * DAY;
  for (let i = 0; i < 5; i++) folderVisits.record('/old', now - 100 * DAY);
  folderVisits.record('/once', now);
  folderVisits.record('/often', now); folderVisits.record('/often', now);
  assert.deepEqual(folderVisits.list(now), ['/often', '/once', '/old']);
  folderVisits.forget('/once');
  assert.deepEqual(folderVisits.list(now), ['/often', '/old']);
  for (let i = 0; i < 250; i++) folderVisits.record(`/f${i}`, now);
  assert.equal(folderVisits.list(now).length, 200);
  assert.equal(folderVisits.list(now)[0], '/often');
});

test('folders open locally from any panel, and dead ones are forgotten', async () => {
  const data = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  const calls = []; const forgotten = [];
  const panel = {
    backend: 'local', error: null,
    async loadDirectory(path) { calls.push(['load', path]); if (this.backend === 'archive') this.backend = this.origin; },
    async disconnectS3(path) { calls.push(['disconnectS3', path]); this.backend = 'local'; },
    async disconnectSftp(path) { calls.push(['disconnectSftp', path]); this.backend = 'local'; },
  };
  globalThis.__navigation = {
    panels: { active: panel },
    sidebarState: { blur() {}, favorites: [{ name: 'Work', path: '/work/' }, { name: 'Logs', path: 's3://b/logs/' }] },
    folderVisits: { list: () => ['/work', '/tmp/x', '/'], forget: path => forgotten.push(path) },
    s3BookmarksState: { bookmarks: [{ id: '1', name: 'Photos', path: 's3://b/photos/' }] },
    sftpBookmarksState: { bookmarks: [] },
  };
  const source = stripTypeScriptTypes(readFileSync(new URL('../src/lib/actions/navigation.ts', import.meta.url), 'utf8'))
    .replace(/import \{([^}]+)\} from ['"][^'"]+['"];/g, (_, names) => `import {${names}} from ${JSON.stringify(data(names.split(',').map(name => `export const ${name.trim()}=globalThis.__navigation.${name.trim()};`).join('')))};`);
  const { folderCommands, navigateLocal } = await import(data(source));

  const folders = folderCommands();
  assert.deepEqual(folders.map(folder => [folder.label, folder.detail]), [['Work', '/work'], ['Logs', 's3://b/logs/'], ['x', '/tmp/x'], ['/', '/'], ['Photos', 's3://b/photos/']]);

  const open = async (backend, path, origin) => { calls.length = 0; Object.assign(panel, { backend, origin }); await navigateLocal(path); return [...calls]; };
  assert.deepEqual(await open('local', '/a'), [['load', '/a']]);
  assert.deepEqual(await open('s3', '/a'), [['disconnectS3', '/a']]);
  assert.deepEqual(await open('sftp', '/a'), [['disconnectSftp', '/a']]);
  assert.deepEqual(await open('s3', 's3://b/logs/'), [['load', 's3://b/logs/']]);
  assert.deepEqual(await open('archive', '/a', 'local'), [['load', '/a']]);
  assert.deepEqual(await open('archive', '/a', 's3'), [['load', '/a'], ['disconnectS3', '/a']]);

  panel.error = 'not found';
  await folders[2].execute();
  assert.deepEqual(forgotten, ['/tmp/x']);
  delete globalThis.__navigation;
});
