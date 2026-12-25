const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');

let handler;
let registrations = 0;
const context = vm.createContext({helen: {onEvent(callback) { handler = callback; registrations++; }}});
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8'), context, {timeout: 1000});
assert.equal(registrations, 1);
assert.equal(typeof handler, 'function');
const baseline = Object.freeze([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1920, 1080]);
const encoded = [0, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1920, 1080];

/** @brief Runs the emitted callback with frozen inputs, asserting no mutation and an owned numeric reply. */
function propose(draft, mask = 14335, before = baseline, actualDetail = 0) {
    const input = Object.freeze([mask, ...before, ...draft, actualDetail]);
    const snapshot = [...input];
    const result = Array.from(handler(31, input));
    assert.deepEqual(input, snapshot);
    assert.equal(result.length, 16);
    return result;
}

assert.deepEqual(propose(baseline), [0, ...encoded, 0], 'No-op proposal must not select any native write');
const cases = [
    {field: 0, value: 1, native: 1, mask: 1, detail: 0},
    {field: 1, value: 0, native: 0, mask: 2, detail: 0},
    {field: 2, value: 5, native: 16, mask: 4, detail: 0},
    {field: 3, value: 1, native: 1, mask: 16392, detail: 1},
    {field: 4, value: 1, native: 1, mask: 16400, detail: 1},
    {field: 5, value: 1, native: 1, mask: 16416, detail: 1},
    {field: 6, value: 1, native: 1, mask: 16448, detail: 1},
    {field: 7, value: 1, native: 1, mask: 16512, detail: 1},
    {field: 8, value: 1, native: 0, mask: 16640, detail: 1},
    {field: 9, value: 1, native: 1, mask: 16896, detail: 2},
    {field: 10, value: 2, native: 2, mask: 1024, detail: 0},
    {field: 12, value: 2560, native: 2560, mask: 4096, detail: 0},
    {field: 13, value: 1440, native: 1440, mask: 8192, detail: 0}
];
/** @brief Literal INI names used only as independent cross-language expectations, never read from native grant data. */
const keys = ['Fullscreen','UseVsync','MaxMultisamples','Bloom','DynamicShadows','MotionBlur','Distortion','FogVolumes',
    'DisableSphericalHarmonicLights','AmbientOcclusion','PhysXLevel','Stereo','ResX','ResY'];
const nativeCases = [{baseline: [...encoded, 0], menu: [...baseline], request: [14335,...baseline,...baseline,0], proposal: propose(baseline), edits: []}];
for (const item of cases) {
    const draft = [...baseline];
    const expected = [...encoded];
    draft[item.field] = item.value;
    expected[item.field] = item.native;
    assert.deepEqual(propose(draft), [item.mask, ...expected, item.detail]);
    const edits = [{section: item.field === 10 ? 'Engine.Engine' : 'SystemSettings', key: keys[item.field],
        value: [2,10,12,13].includes(item.field) ? String(item.native) : (item.native === 0 ? 'False' : 'True')}];
    if (item.detail !== 0) { edits.push({section:'SystemSettings', key:'DetailMode', value:String(item.detail)}); }
    nativeCases.push({baseline: [...encoded, 0], menu: [...baseline], request:[14335,...baseline,...draft,0], proposal: propose(draft), edits});
    assert.throws(() => propose(draft, 14335 & ~(1 << item.field)));
}
const effectsBefore = [...baseline];
effectsBefore[3] = 1;
const effectsAfter = [...effectsBefore];
effectsAfter[4] = 1;
assert.equal(propose(effectsAfter, 14335, effectsBefore, 1)[0], 16, 'Unchanged actual detail must not be rewritten');
assert.equal(propose(baseline, 14335, effectsBefore, 1)[0], 16392, 'Disabling final effect must lower DetailMode');
assert.deepEqual(propose(baseline,14335,baseline,2), [0,...encoded,2], 'No-op must preserve actual detail rather than infer it from effects');
assert.equal(propose(effectsBefore,14335,baseline,1)[0],8,'Change mask must use actual stored detail');
const fullscreenOnly = [...baseline]; fullscreenOnly[0] = 1;
assert.equal(propose(fullscreenOnly,14335,baseline,2)[15],2,'Unrelated display change must preserve actual detail');
nativeCases.push(
    {baseline:[...encoded,2], menu:[...baseline], request:[14335,...baseline,...baseline,2], proposal:propose(baseline,14335,baseline,2), edits:[]},
    {baseline:[...encoded,1], menu:[...baseline], request:[14335,...baseline,...effectsBefore,1], proposal:propose(effectsBefore,14335,baseline,1),
        edits:[{section:'SystemSettings',key:'Bloom',value:'True'}]},
    {baseline:[...encoded,2], menu:[...baseline], request:[14335,...baseline,...fullscreenOnly,2], proposal:propose(fullscreenOnly,14335,baseline,2),
        edits:[{section:'SystemSettings',key:'Fullscreen',value:'True'}]}
);
for (const detail of [-1,3,0.5,NaN,Infinity]) assert.throws(() => propose(baseline,14335,baseline,detail));
const stereo = [...baseline]; stereo[11] = 1;
assert.throws(() => propose(stereo, 16383));
for (const mask of [-1, 16384, 1.5, NaN, Infinity]) assert.throws(() => propose(baseline, mask));
for (const bad of [-1, 0.5, NaN, Infinity, 2147483648]) {
    const draft = [...baseline]; draft[12] = bad;
    assert.throws(() => propose(draft));
    assert.throws(() => propose(baseline, 14335, draft));
}
const zeroSize = [...baseline]; zeroSize[13] = 0;
assert.throws(() => propose(zeroSize));
for (const event of [0, 9, 23, 24, 30, 32, NaN, 31.5]) assert.throws(() => handler(event, [14335, ...baseline, ...baseline]));
for (const count of [0, 1, 14, 28, 29, 31, 64]) assert.throws(() => handler(31, Array(count).fill(0)));
const changed = propose(baseline); changed[1] = 99;
assert.deepEqual(propose(baseline), [0, ...encoded, 0]);
console.log('BATMAN_LIVE_GRAPHICS_HANDLER_PASS');
if (process.argv[3]) {
    const output = path.resolve(process.argv[3]);
    const outputRoot = path.resolve(__dirname, '../../../../output') + path.sep;
    assert.ok(output.toLowerCase().startsWith(outputRoot.toLowerCase()), 'Cross-language fixture must remain under repository output');
    fs.writeFileSync(output, JSON.stringify({cases:nativeCases}), {flag:'wx'});
    console.log('BATMAN_NATIVE_PROPOSAL_FIXTURE_WRITTEN');
}
