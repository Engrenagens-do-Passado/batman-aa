const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/** @brief Computes an independent digest for comparing reconstructed bytes and manifest identities. */
function digest(bytes) {
    return crypto.createHash('sha256').update(bytes).digest('hex');
}

/** @brief Decodes the emitted HGDL records, requiring complete bounded coverage and exact target bytes. */
function verifyDelta(root, entry, originalPath, targetName) {
    const base = fs.readFileSync(originalPath);
    const target = fs.readFileSync(path.join(root, targetName));
    const delta = fs.readFileSync(path.join(root, entry.source.path));
    assert.equal(entry.mode, 'delta-on-read');
    assert.equal(entry.source.kind, 'delta-file');
    assert.equal(entry.source.base.size, base.length);
    assert.equal(entry.source.base.sha256.toLowerCase(), digest(base));
    assert.equal(entry.source.target.size, target.length);
    assert.equal(entry.source.target.sha256.toLowerCase(), digest(target));
    assert.equal(entry.source.chunkSize, 65536);
    assert.equal(delta.toString('ascii', 0, 4), 'HGDL');
    assert.equal(delta.readUInt32LE(4), 1);
    assert.equal(delta.readUInt32LE(8), 0);
    assert.equal(delta.readUInt32LE(12), 65536);
    assert.equal(delta.readBigUInt64LE(16), BigInt(base.length));
    assert.equal(delta.readBigUInt64LE(24), BigInt(target.length));
    assert.equal(delta.subarray(32, 64).toString('hex'), digest(base));
    assert.equal(delta.subarray(64, 96).toString('hex'), digest(target));
    const count = delta.readUInt32LE(96);
    assert.equal(count, Math.ceil(target.length / 65536));
    assert.equal(delta.readBigUInt64LE(100), 116n);
    const payloadStart = 116 + count * 20;
    assert.equal(delta.readBigUInt64LE(108), BigInt(payloadStart));
    assert.ok(payloadStart <= delta.length);
    const reconstructed = Buffer.alloc(target.length);
    let payloadBytes = 0;
    for (let index = 0; index < count; index++) {
        const record = 116 + index * 20;
        const kind = delta.readUInt32LE(record);
        const length = delta.readUInt32LE(record + 4);
        const offset = delta.readBigUInt64LE(record + 8);
        const storedLength = delta.readUInt32LE(record + 16);
        const targetOffset = index * 65536;
        assert.equal(length, Math.min(65536, target.length - targetOffset));
        if (kind === 0) {
            assert.equal(offset, 0n);
            assert.equal(storedLength, 0);
            assert.ok(targetOffset + length <= base.length);
            base.copy(reconstructed, targetOffset, targetOffset, targetOffset + length);
        } else {
            assert.equal(kind, 1);
            assert.equal(offset, BigInt(payloadBytes));
            assert.equal(storedLength, length);
            assert.ok(payloadStart + payloadBytes + length <= delta.length);
            delta.copy(reconstructed, targetOffset, payloadStart + payloadBytes, payloadStart + payloadBytes + length);
            payloadBytes += length;
        }
    }
    assert.equal(payloadStart + payloadBytes, delta.length);
    assert.ok(reconstructed.equals(target), `Delta must reconstruct every byte of ${targetName}`);
}

module.exports = {verifyDelta};
if (require.main === module) {
const root = path.resolve(process.argv[2]);
assert.ok(fs.existsSync(path.join(root, 'files.json')), 'Staging must emit the subtitle virtual-file manifest');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'files.json'), 'utf8'));
assert.deepEqual(Object.keys(manifest), ['virtualFiles']);
assert.equal(manifest.virtualFiles.length, 2);
const builder = path.resolve(__dirname, '../../builder/extracted');
const expected = [
    {id: 'subtitlePausePackage', target: 'BmGame.u', game: 'BmGame/CookedPC/BmGame.u', original: 'bmgame-retail/BmGame.u'},
    {id: 'subtitleFrontendPackage', target: 'Frontend.umap', game: 'BmGame/CookedPC/Maps/Frontend/Frontend.umap', original: 'frontend-retail/Frontend.umap'}
];
for (let index = 0; index < expected.length; index++) {
    const item = expected[index];
    const entry = manifest.virtualFiles[index];
    assert.equal(entry.id, item.id);
    assert.equal(entry.path, item.game);
    assert.equal(entry.source.path, `assets/deltas/${item.target}.hgdelta`);
    verifyDelta(root, entry, path.join(builder, item.original), item.target);
}
assert.deepEqual(fs.readdirSync(path.join(root, 'assets/deltas')).sort(), ['BmGame.u.hgdelta', 'Frontend.umap.hgdelta']);
console.log('PASS: both subtitle deltas reconstruct the exact packages and use only the two declared resources.');
}
