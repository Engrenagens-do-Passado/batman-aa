/** @brief Executes the compiled pack policies; Node/VM are development tools, never game runtime APIs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const bundle = process.argv[2];
const context = vm.createContext({});
if (bundle && fs.existsSync(bundle)) {
    vm.runInContext(fs.readFileSync(bundle, 'utf8'), context, { timeout: 1000 });
}

test('compiled subtitle policy preserves six scale/font pairs and their saved inverse', () => {
    assert.ok(context.BatmanPolicy?.SubtitlePolicy, 'Compiled SubtitlePolicy is required');
    const policy = context.BatmanPolicy.SubtitlePolicy;
    const scales = [1, 1.5, 2, 4, 6, 8];
    const fonts = [5, 6, 7, 8, 9, 10];
    for (let state = 0; state < 6; ++state) {
        assert.equal(policy.Scale(state), scales[state]);
        assert.equal(policy.FontSize(state), fonts[state]);
        assert.equal(policy.State(fonts[state]), state);
    }
});

test('subtitle policy refuses malformed states instead of inventing a size', () => {
    assert.ok(context.BatmanPolicy?.SubtitlePolicy, 'Compiled SubtitlePolicy is required');
    const policy = context.BatmanPolicy.SubtitlePolicy;
    for (const value of [-1, 6, 0.5, NaN, Infinity, -Infinity, '3', null, undefined]) {
        assert.throws(() => policy.Scale(value));
        assert.throws(() => policy.FontSize(value));
    }
    for (const value of [4, 11, 5.5, NaN, Infinity, '8', null, undefined]) {
        assert.throws(() => policy.State(value));
    }
});

test('graphics encodings preserve every direct ABI field and MSAA discontinuity', () => {
    assert.ok(context.BatmanPolicy?.GraphicsPolicy, 'Compiled GraphicsPolicy is required');
    const policy = context.BatmanPolicy.GraphicsPolicy;
    for (const field of [0, 1, 3, 4, 5, 6, 7, 9, 11]) {
        for (const value of [0, 1]) {
            assert.equal(policy.Encode(field, value), value);
            assert.equal(policy.Decode(field, value), value);
        }
    }
    for (const sample of [{ state: 0, raw: 1 }, { state: 1, raw: 2 }, { state: 2, raw: 4 }, { state: 3, raw: 8 }, { state: 5, raw: 16 }]) {
        assert.equal(policy.Encode(2, sample.state), sample.raw);
        assert.equal(policy.Decode(2, sample.raw), sample.state);
    }
    assert.equal(policy.Decode(2, 0), 0);
    assert.equal(policy.Encode(8, 0), 1);
    assert.equal(policy.Encode(8, 1), 0);
    assert.equal(policy.Decode(8, 0), 1);
    assert.equal(policy.Decode(8, 1), 0);
    for (const value of [0, 1, 2]) {
        assert.equal(policy.Encode(10, value), value);
        assert.equal(policy.Decode(10, value), value);
    }
    for (const field of [12, 13]) {
        for (const value of [1, 1080, 2560, 2147483647]) {
            assert.equal(policy.Encode(field, value), value);
            assert.equal(policy.Decode(field, value), value);
        }
    }
});

test('graphics encodings reject invalid fields, coercion, aliases and native integer overflow', () => {
    assert.ok(context.BatmanPolicy?.GraphicsPolicy, 'Compiled GraphicsPolicy is required');
    const policy = context.BatmanPolicy.GraphicsPolicy;
    for (const field of [-1, 14, 0.5, NaN, Infinity, '0', null, undefined]) {
        assert.throws(() => policy.Encode(field, 1));
        assert.throws(() => policy.Decode(field, 1));
    }
    for (let field = 0; field < 14; ++field) {
        for (const value of [-1, 0.5, NaN, Infinity, 2147483648, '1', null, undefined]) {
            assert.throws(() => policy.Encode(field, value));
            assert.throws(() => policy.Decode(field, value));
        }
    }
    for (const value of [4, 6, 16]) { assert.throws(() => policy.Encode(2, value)); }
    for (const value of [3, 5, 6]) { assert.throws(() => policy.Decode(2, value)); }
    for (const field of [0, 1, 3, 4, 5, 6, 7, 8, 9, 11]) {
        assert.throws(() => policy.Encode(field, 2));
        assert.throws(() => policy.Decode(field, 2));
    }
    assert.throws(() => policy.Encode(10, 3));
    assert.throws(() => policy.Decode(10, 3));
    for (const field of [12, 13]) {
        assert.throws(() => policy.Encode(field, 0));
        assert.throws(() => policy.Decode(field, 0));
    }
});

test('detail presets preserve unrelated fields and derive custom detail mode without mutating inputs', () => {
    assert.ok(context.BatmanPolicy?.GraphicsPolicy, 'Compiled GraphicsPolicy is required');
    const policy = context.BatmanPolicy.GraphicsPolicy;
    const original = [1, 1, 5, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2560, 1440];
    const fixtures = [
        { level: 0, mode: 0, draft: [1, 1, 5, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2560, 1440] },
        { level: 1, mode: 1, draft: [1, 1, 5, 1, 1, 0, 0, 0, 0, 0, 2, 0, 2560, 1440] },
        { level: 2, mode: 1, draft: [1, 1, 5, 1, 1, 1, 1, 1, 1, 0, 2, 0, 2560, 1440] },
        { level: 3, mode: 2, draft: [1, 1, 5, 1, 1, 1, 1, 1, 1, 1, 2, 0, 2560, 1440] }
    ];
    for (const fixture of fixtures) {
        const draft = policy.Preset(original, fixture.level);
        assert.deepEqual(Array.from(draft), fixture.draft);
        assert.equal(policy.DetailLevel(draft), fixture.level);
        assert.equal(policy.DetailMode(draft), fixture.mode);
        assert.equal(Object.isFrozen(draft), true);
    }
    assert.deepEqual(original, [1, 1, 5, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2560, 1440]);
    const custom = [...original];
    custom[3] = 1;
    assert.equal(policy.DetailLevel(custom), 4);
    assert.equal(policy.DetailMode(custom), 1);
    custom[9] = 1;
    assert.equal(policy.DetailLevel(custom), 4);
    assert.equal(policy.DetailMode(custom), 2);
    for (const level of [-1, 4, 0.5, NaN, '1']) { assert.throws(() => policy.Preset(original, level)); }
    for (const draft of [[], original.slice(1), [...original, 0], null]) {
        assert.throws(() => policy.Preset(draft, 0));
        assert.throws(() => policy.DetailLevel(draft));
        assert.throws(() => policy.DetailMode(draft));
    }
});

test('changed-field plans preserve section, key, value and field order for every supported edit', () => {
    const policy = context.BatmanPolicy.GraphicsPolicy;
    assert.equal(typeof policy.Plan, 'function', 'GraphicsPolicy.Plan is required');
    const baseline = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1920, 1080];
    const draft = [1, 1, 5, 1, 1, 1, 1, 1, 1, 1, 2, 0, 2560, 1440];
    const result = policy.Plan(baseline, draft, 14335);
    assert.deepEqual(JSON.parse(JSON.stringify(result)), [
        { Field: 0, Section: 'SystemSettings', Key: 'Fullscreen', Value: 1 },
        { Field: 1, Section: 'SystemSettings', Key: 'UseVsync', Value: 1 },
        { Field: 2, Section: 'SystemSettings', Key: 'MaxMultisamples', Value: 16 },
        { Field: 3, Section: 'SystemSettings', Key: 'Bloom', Value: 1 },
        { Field: 4, Section: 'SystemSettings', Key: 'DynamicShadows', Value: 1 },
        { Field: 5, Section: 'SystemSettings', Key: 'MotionBlur', Value: 1 },
        { Field: 6, Section: 'SystemSettings', Key: 'Distortion', Value: 1 },
        { Field: 7, Section: 'SystemSettings', Key: 'FogVolumes', Value: 1 },
        { Field: 8, Section: 'SystemSettings', Key: 'DisableSphericalHarmonicLights', Value: 0 },
        { Field: 9, Section: 'SystemSettings', Key: 'AmbientOcclusion', Value: 1 },
        { Field: 10, Section: 'Engine.Engine', Key: 'PhysXLevel', Value: 2 },
        { Field: 12, Section: 'SystemSettings', Key: 'ResX', Value: 2560 },
        { Field: 13, Section: 'SystemSettings', Key: 'ResY', Value: 1440 }
    ]);
    assert.equal(Object.isFrozen(result), true);
    for (const edit of result) { assert.equal(Object.isFrozen(edit), true); }
    assert.deepEqual(baseline, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1920, 1080]);
    assert.deepEqual(draft, [1, 1, 5, 1, 1, 1, 1, 1, 1, 1, 2, 0, 2560, 1440]);
    draft[3] = 0;
    assert.equal(result[3].Value, 1);
});

test('plan validates whole drafts, refuses unsupported edits and never enables Stereo', () => {
    const policy = context.BatmanPolicy.GraphicsPolicy;
    assert.equal(typeof policy.Plan, 'function', 'GraphicsPolicy.Plan is required');
    const baseline = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1920, 1080];
    assert.equal(policy.Plan(baseline, baseline, 0).length, 0);
    for (let field = 0; field < 14; ++field) {
        const draft = [...baseline];
        draft[field] += 1;
        assert.throws(() => policy.Plan(baseline, draft, 0));
        if (field === 11) {
            assert.throws(() => policy.Plan(baseline, draft, 16383));
        } else {
            assert.equal(policy.Plan(baseline, draft, 1 << field).length, 1);
        }
    }
    for (const mask of [-1, 16384, 0.5, NaN, Infinity, '1', null]) {
        assert.throws(() => policy.Plan(baseline, baseline, mask));
    }
    for (const invalid of [[], baseline.slice(1), [...baseline, 0], null]) {
        assert.throws(() => policy.Plan(invalid, baseline, 14335));
        assert.throws(() => policy.Plan(baseline, invalid, 14335));
    }
    const corrupt = [...baseline];
    corrupt[2] = 4;
    assert.throws(() => policy.Plan(corrupt, corrupt, 14335));
});
