import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

function validatePlatforms(manifest, tag, release, required) {
  const repository = 'GoblinAssembly/GitGoblin';
  if (release) assert.equal(release.tag_name, tag, 'Release tag mismatch');
  const prefix = `https://github.com/${repository}/releases/download/${encodeURIComponent(tag)}/`;
  const apiPrefix = `https://api.github.com/repos/${repository}/releases/assets/`;
  assert.equal(manifest.version.replace(/^v/, ''), tag.replace(/^v/, ''));
  for (const platform of required)
    assert.ok(manifest.platforms?.[platform], `Missing platform ${platform}`);
  const assets = new Map();
  for (const [platform, artifact] of Object.entries(manifest.platforms)) {
    assert.ok(artifact?.signature?.trim(), `Missing signature for ${platform}`);
    const url = new URL(artifact.url);
    assert.ok(!url.username && !url.password && !url.search && !url.hash, `Invalid URL for ${platform}`);
    const browserUrl = artifact.url.startsWith(prefix) && artifact.url.length > prefix.length;
    const apiUrl = artifact.url.startsWith(apiPrefix) && /^\d+$/.test(artifact.url.slice(apiPrefix.length));
    assert.ok(browserUrl || apiUrl, `Invalid URL for ${platform}`);
    if (apiUrl) assert.ok(release, 'Release metadata is required to validate API asset URLs');
    if (release) {
      const asset = release.assets.find(asset => asset.url === artifact.url || `${prefix}${encodeURIComponent(asset.name)}` === artifact.url);
      assert.ok(asset, `Asset for ${platform} does not belong to ${tag}`);
      assets.set(platform, asset);
    }
  }
  return assets;
}

export function validateWindowsPreview(manifest, tag, release) {
  assert.ok(release, 'Windows downloads require release metadata');
  const assets = validatePlatforms(manifest, tag, release, ['windows-x86_64', 'windows-x86_64-nsis', 'windows-x86_64-msi']);
  const uploaded = asset => asset?.state === 'uploaded' && asset.size > 0;
  for (const [kind, suffix] of [['nsis', '-setup.exe'], ['msi', '.msi']]) {
    const installer = assets.get(`windows-x86_64-${kind}`);
    assert.ok(uploaded(installer) && installer.name.endsWith(suffix), `Missing ${kind} installer`);
    assert.ok(release.assets.some(asset => asset.name === installer.name + '.sig' && uploaded(asset)), `Missing ${kind} signature`);
  }
  assert.equal(assets.get('windows-x86_64'), assets.get('windows-x86_64-nsis'), 'Expected NSIS as the default Windows update');
}

export function validateManifest(manifest, tag, release) {
  validatePlatforms(manifest, tag, release, ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64']);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , manifestPath, tag, releasePath, mode] = process.argv;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const release = releasePath ? JSON.parse(readFileSync(releasePath, 'utf8')) : undefined;
  if (mode === '--windows-preview') {
    validateWindowsPreview(manifest, tag, release);
    console.log('Both Windows installers and their signatures are ready');
  } else {
    validateManifest(manifest, tag, release);
    console.log('All required updater platforms are present and signed');
  }
}
