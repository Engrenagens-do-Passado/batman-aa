const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const childProcess = require('node:child_process');

/** @brief Enumerates the actual staged tree to catch extra legacy files as well as missing required assets. */
function inventory(root, relative = '') {
    const files = [];
    for (const entry of fs.readdirSync(path.join(root, relative), {withFileTypes: true})) {
        const name = relative ? `${relative}/${entry.name}` : entry.name;
        assert.ok(!entry.isSymbolicLink(), 'Staged payload must not contain links');
        if (entry.isDirectory()) files.push(...inventory(root, name));
        else files.push(name);
    }
    return files.sort();
}

/** @brief Hashes staged bytes rather than trusting the build report's inventory. */
function hash(file) {
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
}

const root = path.resolve(process.argv[2]);
assert.ok(fs.existsSync(path.join(root, 'config/live-profiles/batman.subtitle.live.json')), 'Staging must supply the independently installable live profile');
const prefix = 'packs/batman-aa-live-subtitles/';
const build = `${prefix}builds/steam-goty-1.0/`;
const expected = [
    `${prefix}pack.json`, `${prefix}scripts/handler.js`,
    ...['build.json', 'hooks.json', 'textures.json', 'files.json',
        'assets/native/batman-global-text-scale.bin', 'assets/native/menu-dispatch.bin',
        'assets/textures/subtitle_scaled.dds', 'assets/deltas/BmGame.u.hgdelta', 'assets/deltas/Frontend.umap.hgdelta'].map(name => build + name),
    'config/live-profiles/batman.subtitle.live.json', 'script-runtime/HelenLiveWorker.exe'
].sort();
assert.deepEqual(inventory(root), expected);
const profilePath = path.join(root, 'config/live-profiles/batman.subtitle.live.json');
const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
assert.match(profile.containerName, /^HelenHook\.Script\.[0-9a-f]{32}$/);
assert.equal(profile.workerSha256, hash(path.join(root, profile.worker)));
assert.equal(hash(path.join(root, build, 'assets/textures/subtitle_scaled.dds')), 'E45B95CA58EA2F5424D4F91BEB56868BA51226502BEEFAC39E91EC92568CA29F');
assert.deepEqual(fs.readFileSync(path.join(root, build, 'assets/native/menu-dispatch.bin')), Buffer.from([0xBA, 0, 0, 0, 0, 0xE9, 0, 0, 0, 0]));
const scaleBlob = fs.readFileSync(path.join(root, build, 'assets/native/batman-global-text-scale.bin'));
for (const offset of [2, 36, 58]) assert.equal(scaleBlob.readUInt32LE(offset), 0, 'Fresh recipe must leave relocation fields unbound');
childProcess.execFileSync(process.execPath, [path.join(__dirname, 'Test-LiveDefinition.js'), path.join(root, prefix), profilePath], {stdio: 'inherit'});
childProcess.execFileSync(process.execPath, [path.join(__dirname, 'Test-Handler.js'), path.join(root, prefix, 'scripts/handler.js')], {stdio: 'inherit'});
console.log('PASS: exact live subtitle payload inventory, staged worker identity, texture and unbound native recipes.');
