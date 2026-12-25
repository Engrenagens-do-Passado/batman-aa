const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {inflateSync} = require('node:zlib');
const {spawnSync} = require('node:child_process');

const [movie, manifest, scratch] = process.argv.slice(2);
assert(movie && manifest && scratch, 'Provide Controller.gfx, a reviewed manifest and a writable temporary folder');
const builder = path.join(__dirname, 'ComparisonBuilder/bin/Release/net8.0-windows/ComparisonBuilder.dll');
const directory = fs.mkdtempSync(path.join(scratch, 'comparison-test-'));
const reviewed = JSON.parse(fs.readFileSync(manifest, 'utf8'));
for (const pair of reviewed.comparisons) {
    for (const asset of [pair.off, pair.on]) {
        assert.equal(path.basename(asset.file), asset.file);
        fs.copyFileSync(path.join(path.dirname(manifest), asset.file), path.join(directory, asset.file));
    }
}

/** @brief Ensure validation errors stop before a movie is published and identify the offending input. */
function check(name, data, expectedError) {
    const spec = path.join(directory, name + '.json');
    const result = path.join(directory, name + '.gfx');
    fs.writeFileSync(spec, JSON.stringify(data));
    const run = spawnSync('dotnet', [builder, movie, spec, result], {encoding: 'utf8'});
    if (run.error) throw run.error;
    if (expectedError) {
        assert.equal(run.status, 1, name + ' ' + run.stderr);
        assert.match(run.stderr, expectedError);
        assert.equal(fs.existsSync(result), false);
    } else {
        assert.equal(run.status, 0, run.stderr);
        const bytes = fs.readFileSync(result);
        assert.equal(bytes.toString('ascii', 0, 3), 'GFX');
        assert.equal(bytes.readUInt32LE(4), bytes.length);
        return bytes;
    }
}

/** @brief Compare all movie tags and the complete photographic regions independently of Windows glyph antialiasing. */
function inspect(bytes) {
    const tags = [];
    let position = 12 + Math.ceil((5 + 4 * (bytes[8] >> 3)) / 8);
    let photos = 0;
    while (position < bytes.length) {
        const header = bytes.readUInt16LE(position);
        position += 2;
        const code = header >> 6;
        let length = header & 63;
        if (length === 63) {
            length = bytes.readUInt32LE(position);
            position += 4;
        }
        const data = bytes.subarray(position, position + length);
        position += length;
        assert.equal(data.length, length);
        if (code !== 36 || data.readUInt16LE(0) < 2003 || data.readUInt16LE(0) > 2042) {
            tags.push({code, data});
            continue;
        }
        const width = data.readUInt16LE(3);
        const height = data.readUInt16LE(5);
        const pixels = inflateSync(data.subarray(7));
        assert.equal(width, 880);
        assert.equal(pixels.length, width * height * 4);
        assert(height === 248 || height === 1024);
        if (height === 1024) {
            ++photos;
            for (const top of [76, 550]) {
                for (let y = top; y < top + 52; ++y) {
                    pixels.fill(0, (y * width + 20) * 4, (y * width + 133) * 4);
                }
            }
        }
        tags.push({code, header: data.subarray(0, 7), image: height === 1024 ? pixels.subarray(76 * width * 4) : undefined});
    }
    assert.equal(photos, reviewed.comparisons.length);
    return tags;
}

const original = inspect(check('original', reviewed));
assert.deepEqual(original, inspect(check('repeat', reviewed)));
if (process.argv[5]) assert.deepEqual(original, inspect(fs.readFileSync(process.argv[5])));
const first = reviewed.comparisons[0];
check('empty', {...reviewed, comparisons: []}, /No verified comparisons/);
check('duplicate', {...reviewed, comparisons: [first, first]}, /Duplicate comparison row/);
check('scene', {...reviewed, scene: 'unknown'}, /Expected the Asylum/);
check('polarity', {...reviewed, comparisons: [{...first, on: {...first.on, value: first.off.value}}]}, /Invalid or identical/);
check('identical', {...reviewed, comparisons: [{...first, on: {...first.on, sha256: first.off.sha256}}]}, /Invalid or identical/);
check('hash', {...reviewed, comparisons: [{...first, off: {...first.off, sha256: '0'.repeat(64)}}]}, /Screenshot changed/);
check('crop', {...reviewed, comparisons: [{...first, crop: {...first.crop, y: 9999}}]}, /Invalid shared crop/);
check('nonvisual', {...reviewed, comparisons: [{...first, setting: 'UseVsync'}]}, /Unknown or nonvisual/);
check('outside', {...reviewed, comparisons: [{...first, off: {...first.off, file: '../test.jpg'}}]}, /local JPEG name/);
console.log('PASS repeated movie generation and 9 invalid comparison sets');
