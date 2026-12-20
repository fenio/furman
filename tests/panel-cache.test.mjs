import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { compileModule } from 'svelte/compiler';
import { NavigationCache } from '../src/lib/utils/navigation-cache.ts';

const data = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
const noops = names => data(names.split(' ').map(name => `export const ${name}=async()=>{};`).join(''));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const row = name => ({ path: `s3://bucket/${name}`, name, is_dir: false, size: 1, modified: 0 });
let fixtureId = 0;

async function panelFixture(fetch, tauri) {
  const key = `panelCacheFixture${fixtureId++}`;
  const fixture = { cache: new NavigationCache(), fetch, onStored: () => {}, visits: [] };
  globalThis[key] = fixture;
  const put = fixture.cache.put.bind(fixture.cache);
  fixture.cache.put = (...args) => { const result = put(...args); fixture.onStored(result); return result; };
  const dependencies = {
    '#lib/utils/error-report.js': new URL('../src/lib/utils/error-report.ts', import.meta.url).href,
    '#lib/utils/archive.js': new URL('../src/lib/utils/archive.ts', import.meta.url).href,
    '#lib/utils/sort.js': new URL('../src/lib/utils/sort.ts', import.meta.url).href,
    '#lib/utils/progressive-listing.js': new URL('../src/lib/utils/progressive-listing.ts', import.meta.url).href,
    '#lib/services/tauri.js': tauri ?? noops('listDirectory listDirectoryStreamed listArchive watchDirectory unwatchDirectory getGitRepoInfo getDirectorySize cleanupTempPath'),
    '#lib/services/sftp.js': noops('sftpConnect sftpDisconnect sftpListObjects'),
    '#lib/services/mount.js': data('export const mountNetworkShare=async()=>{};'),
    '#lib/services/s3.js': data(`export const s3Connect=async()=>{};export const s3Disconnect=async()=>{};export const s3IsObjectEncrypted=async()=>{};export const s3ListObjectsPage=(...args)=>globalThis[${JSON.stringify(key)}].fetch(...args);`),
    '#lib/state/app.svelte.js': data('export const appState={sortField:"name",sortDirection:"asc",defaultViewMode:"list",closeModal(){},showInput(...args){globalThis.__panelInput=args;}};'),
    '#lib/state/connections.svelte.js': data('export const connectionsState={};'),
    '#lib/state/folder-visits.js': data(`export const folderVisits={record:path=>globalThis[${JSON.stringify(key)}].visits.push(path)};`),
    '#lib/state/comparison.svelte.js': data('export const comparisonState={active:false};'),
    '#lib/state/navigation-cache.svelte.js': data(`export const s3NavigationCache=globalThis[${JSON.stringify(key)}].cache;export const clearS3NavigationCache=()=>s3NavigationCache.clear();`),
  };
  const source = stripTypeScriptTypes(readFileSync(new URL('../src/lib/state/panels.svelte.ts', import.meta.url), 'utf8'));
  const compiled = compileModule(source, { generate: 'client', filename: 'panels.svelte.js' }).js.code
    .replace(/from (['"])([^'"]+)\1/g, (_, quote, name) => {
      const resolved = dependencies[name] ?? (name.startsWith('svelte') ? import.meta.resolve(name) : null);
      assert.ok(resolved, `Unmapped panel import: ${name}`);
      return `from ${JSON.stringify(resolved)}`;
    });
  const { PanelData } = await import(data(compiled));
  const panel = new PanelData('left');
  panel.backend = 's3'; panel.s3Connection = { connectionId: 'connection', bucket: 'bucket' };
  return { ...fixture, panel, stored: () => { const next = deferred(); fixture.onStored = next.resolve; return next.promise; }, cleanup: () => { panel.disposeS3Listing(); delete globalThis[key]; } };
}

test('actual panel navigation reuses complete views but same-path Refresh always fetches', async () => {
  const calls = [];
  const fixture = await panelFixture(async (id, prefix) => { calls.push([id, prefix]); return { entries: [row(prefix + 'file')], next_token: null }; });
  try {
    let stored = fixture.stored(); await fixture.panel.loadDirectory('s3://bucket/a/'); await stored;
    stored = fixture.stored(); await fixture.panel.loadDirectory('s3://bucket/b/'); await stored;
    fixture.panel.goBack();
    assert.equal(calls.length, 2);
    assert.equal(fixture.panel.s3ListingProgress.source, 'cache');
    assert.equal(fixture.panel.s3ListingProgress.requests, 0);
    fixture.panel.goForward();
    assert.equal(fixture.panel.path, 's3://bucket/b/');
    assert.equal(calls.length, 2);
    fixture.panel.goBack();
    stored = fixture.stored(); await fixture.panel.loadDirectory(fixture.panel.path); await stored;
    assert.equal(calls.length, 3);
    assert.equal(fixture.panel.s3ListingProgress.source, 'network');
  } finally { fixture.cleanup(); }
});

test('actual panel never caches partial/cancelled listings or late results after invalidation', async () => {
  const second = deferred(); const started = deferred();
  const fixture = await panelFixture(async (_id, _prefix, token) => {
    if (token === null) return { entries: [row('partial')], next_token: 'next' };
    started.resolve(); return second.promise;
  });
  try {
    await fixture.panel.loadDirectory('s3://bucket/a/'); await started.promise;
    assert.equal(fixture.panel.entries.length, 1);
    assert.equal(fixture.cache.stats().views, 0);
    fixture.panel.cancelS3Listing(); second.resolve({ entries: [row('late')], next_token: null });
    await new Promise(setImmediate);
    assert.equal(fixture.cache.stats().views, 0);
    assert.equal(fixture.panel.s3ListingProgress.status, 'cancelled');
    assert.equal(fixture.panel.entries.length, 1);
  } finally { fixture.cleanup(); }

  const result = deferred(); const late = await panelFixture(() => result.promise);
  try {
    const stored = late.stored(); await late.panel.loadDirectory('s3://bucket/a/');
    late.cache.clear(); result.resolve({ entries: [row('late')], next_token: null });
    assert.equal(await stored, false);
    assert.equal(late.cache.stats().views, 0);
  } finally { late.cleanup(); }
});

test('actual panel does not reuse another connection or cache failed prefixes', async () => {
  let calls = 0;
  const fixture = await panelFixture(async () => { calls++; return { entries: [row('file')], next_token: null }; });
  try {
    let stored = fixture.stored(); await fixture.panel.loadDirectory('s3://bucket/a/'); await stored;
    stored = fixture.stored(); await fixture.panel.loadDirectory('s3://bucket/b/'); await stored;
    fixture.panel.s3Connection = { connectionId: 'different-profile-revision', bucket: 'bucket' };
    stored = fixture.stored(); await fixture.panel.loadDirectory('s3://bucket/a/'); await stored;
    assert.equal(calls, 3);
    assert.equal(fixture.panel.s3ListingProgress.source, 'network');
  } finally { fixture.cleanup(); }
  const failed = await panelFixture(async () => { throw new Error('provider failure'); });
  try {
    await failed.panel.loadDirectory('s3://bucket/a/'); await new Promise(setImmediate);
    assert.equal(failed.cache.stats().views, 0);
    assert.equal(failed.panel.s3ListingProgress.status, 'error');
    assert.ok(failed.panel.s3ListingProgress.error.includes('provider failure'));
  } finally { failed.cleanup(); }
});

test('local navigation watches and records the folder just opened, not the previous one', async () => {
  const watched = [];
  globalThis.__localListing = (command, args) => {
    if (command === 'watch_directory') watched.push(args.path);
    // Like the Rust command: reply at once, deliver the listing later.
    if (command === 'list_directory_streamed') setTimeout(() => args.channel.onmessage({ type: 'Done', path: args.path, free_space: 0 }), 5);
  };
  const core = data('export const invoke=async(...args)=>globalThis.__localListing(...args);export class Channel{}');
  const tauri = data(stripTypeScriptTypes(readFileSync(new URL('../src/lib/services/tauri.ts', import.meta.url), 'utf8')).replace(/(['"])@tauri-apps\/api\/core\1/, JSON.stringify(core)));
  const { panel, visits, cleanup } = await panelFixture(async () => {}, tauri);
  try {
    panel.backend = 'local';
    for (const path of ['/home', '/home/Public', '/home/Public/sub']) await panel.loadDirectory(path);
    await new Promise(setImmediate);
    assert.deepEqual(watched, ['/home', '/home/Public', '/home/Public/sub']);
    assert.deepEqual([...panel.history], ['/home', '/home/Public', '/home/Public/sub']);
    await panel.loadDirectory('/home/Public/sub'); // Refreshing is not a visit.
    assert.deepEqual(visits, ['/home', '/home/Public', '/home/Public/sub']);
    globalThis.__localListing = () => { throw new Error('not found'); };
    await panel.loadDirectory('/missing');
    assert.match(panel.error, /not found/);
    assert.equal(panel.loading, false);
  } finally { cleanup(); delete globalThis.__localListing; }
});

test('a protected archive asks for its password, repeats after a wrong one, and cancel goes back', async () => {
  const tauri = data(`
    const listing = (path) => ({ path, entries: [], total_size: 0, free_space: 0 });
    export const listArchive = async (path, internal, password) => {
      if (password !== 'right') throw 'Archive password is missing or wrong';
      return listing('[a.7z]');
    };
    export const listDirectoryStreamed = async (path, emit) => { globalThis.__localFolder = path; };
    ${['listDirectory', 'watchDirectory', 'unwatchDirectory', 'getGitRepoInfo', 'getDirectorySize', 'cleanupTempPath'].map((n) => `export const ${n}=async()=>{};`).join('')}`);
  const fixture = await panelFixture(async () => ({ entries: [], next_token: null }), tauri);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  try {
    const { panel } = fixture;
    await panel.enterArchive('/work/a.7z');
    assert.equal(globalThis.__panelInput[0], 'Archive password:');
    globalThis.__panelInput[2]('wrong'); await settle();
    assert.match(globalThis.__panelInput[0], /^Wrong password/);
    globalThis.__panelInput[2]('right'); await settle();
    assert.equal(panel.path, '[a.7z]');
    assert.equal(panel.error, null);

    await panel.enterArchive('/work/a.7z');
    assert.equal(globalThis.__panelInput[0], 'Archive password:');
    globalThis.__panelInput[4](); await settle();
    assert.equal(panel.backend, 'local');
    assert.equal(globalThis.__localFolder, '/work');
  } finally { fixture.cleanup(); delete globalThis.__panelInput; delete globalThis.__localFolder; }
});
