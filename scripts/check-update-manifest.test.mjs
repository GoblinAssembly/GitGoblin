import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest, validateWindowsPreview } from './check-update-manifest.mjs';
const repo = 'GoblinAssembly/GitGoblin';
const platforms = ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64', 'linux-x86_64'];
function fixture(api = true) {
  const assets = platforms.map((name, i) => ({ name, url: `https://api.github.com/repos/${repo}/releases/assets/${i + 1}` }));
  return { release: { tag_name: 'v0.1.0', assets }, manifest: { version: '0.1.0', platforms: Object.fromEntries(assets.map(asset => [asset.name, { signature: 'signature', url: api ? asset.url : `https://github.com/${repo}/releases/download/v0.1.0/${asset.name}` }])) } };
}
test('accepts both API asset URLs and tagged browser URLs belonging to the release', () => {
  for (const api of [true, false]) {
    const { manifest, release } = fixture(api);
    validateManifest(manifest, 'v0.1.0', release);
  }
});
test('accepts releases without Linux while Linux builds are paused', () => {
  const { manifest, release } = fixture();
  delete manifest.platforms['linux-x86_64'];
  validateManifest(manifest, 'v0.1.0', release);
});
function windowsPreview() {
  const assets = ['GitGoblin_0.1.0_x64-setup.exe', 'GitGoblin_0.1.0_x64_en-US.msi']
    .flatMap(name => [name, name + '.sig'])
    .map((name, i) => ({ name, url: `https://api.github.com/repos/${repo}/releases/assets/${i + 1}`, size: 1, state: 'uploaded' }));
  const setup = { signature: 'setup', url: assets[0].url };
  const msi = { signature: 'msi', url: assets[2].url };
  return {
    release: { tag_name: 'v0.1.0', assets },
    manifest: { version: '0.1.0', platforms: { 'windows-x86_64': setup, 'windows-x86_64-nsis': setup, 'windows-x86_64-msi': msi } },
  };
}
test('Windows downloads can go public before macOS, but the update feed cannot', () => {
  const { manifest, release } = windowsPreview();
  validateWindowsPreview(manifest, 'v0.1.0', release);
  assert.throws(() => validateManifest(manifest, 'v0.1.0', release), /Missing platform darwin/);
});
test('requires both Windows installers and their signatures on the same release', () => {
  for (const mutate of [
    ({ release }) => release.assets.pop(),
    ({ release }) => release.assets[0].state = 'starter',
    ({ release }) => release.assets[2].size = 0,
    ({ manifest }) => delete manifest.platforms['windows-x86_64-msi'],
    ({ manifest }) => manifest.platforms['windows-x86_64-msi'].signature = '',
    ({ manifest }) => manifest.platforms['windows-x86_64-msi'].url = manifest.platforms['windows-x86_64'].url,
    ({ manifest }) => manifest.platforms['windows-x86_64'].url += '999',
  ]) {
    const data = windowsPreview();
    mutate(data);
    assert.throws(() => validateWindowsPreview(data.manifest, 'v0.1.0', data.release));
  }
});
test('rejects unknown assets, other hosts, wrong tags, missing platforms and signatures', () => {
  for (const mutate of [
    m => m.platforms['windows-x86_64'].url += '999',
    m => m.platforms['windows-x86_64'].url = 'https://example.com/file.exe',
    m => delete m.platforms['darwin-aarch64'],
    m => m.platforms['windows-x86_64'].signature = '',
    m => m.version = '0.2.0',
  ]) {
    const { manifest, release } = fixture(); mutate(manifest);
    assert.throws(() => validateManifest(manifest, 'v0.1.0', release));
  }
  const { manifest } = fixture();
  assert.throws(() => validateManifest(manifest, 'v0.1.0'));
});
