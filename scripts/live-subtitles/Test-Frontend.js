const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

/** @brief Loads actual ActionScript methods; the fixture supplies only engine storage and the native boundary. */
function create(source, scale) {
    const calls = [];
    const native = {scale, status: 0, submit: 0, subtitles: 1};
    const context = vm.createContext({flash: {external: {ExternalInterface: {call(name, ...args) {
        calls.push([name, ...args]);
        switch (name) {
        case 'Helen_SubtitleRead': assert.equal(args.length, 0); return native.scale;
        case 'Helen_SubtitleStatus': assert.equal(args.length, 0); return native.status;
        case 'Helen_SubtitleChange': assert.equal(args.length, 1); return native.submit;
        case 'Helen_SubtitleClose': assert.equal(args.length, 0); return 3;
        case 'FE_GetStock': return 1;
        case 'FE_GetSubtitles': return native.subtitles;
        case 'FE_GetDefaultStock': return 0;
        case 'FE_SetStock': return undefined;
        case 'FE_PlaySoundFromString': return undefined;
        default: throw new Error('Unexpected/legacy callback: ' + name);
        }
    }}}}, getTimer() { throw new Error('Timer-based frontend'); }});
    const item = {ItemText: {}, Label: {}, LeftClicker: {}, RightClicker: {}};
    const pattern = /function\s+(\w+)\s*\(([^)]*)\)\s*\{/g;
    for (let match; (match = pattern.exec(source));) {
        let depth = 1;
        let end = pattern.lastIndex;
        const begin = end;
        for (; depth && end < source.length; end++) {
            if (source[end] === '{') depth++;
            if (source[end] === '}') depth--;
        }
        assert.equal(depth, 0);
        if (match[1] !== 'ListItem') {
            item[match[1]] = vm.runInContext('(function(' + match[2] + '){' + source.slice(begin, end - 1) + '})', context);
        }
        pattern.lastIndex = end;
    }
    return {item, native, calls};
}

/** @brief Initializes the actual dedicated row rather than a reimplemented controller. */
function initialize(source, scale) {
    const test = create(source, scale);
    test.item.Init('SubtitleSize', 'Small', 'Medium', 'Large', 'XL', 'XXL', 'XXXL');
    return test;
}

const source = fs.readFileSync(process.argv[2], 'utf8');
for (const [index, scale] of [1, 1.5, 2, 4, 6, 8].entries()) {
    const test = initialize(source, scale);
    assert.equal(test.item.State, index);
    assert.equal(test.item.Label.text, 'Subtitle Size');
    test.item.UpdateLRMarkers();
    assert.deepEqual(test.calls.filter(c => c[0].startsWith('Helen_')), [['Helen_SubtitleRead']], 'Initializing/rendering issued a write');
}
const test = initialize(source, 2);
test.item.Increment();
assert.equal(test.item.State, 2, 'Accepted is not yet applied');
assert.equal(test.item.SubtitlePending, true);
test.item.Decrement();
assert.equal(test.calls.filter(c => c[0] === 'Helen_SubtitleChange').length, 1, 'Pending request was overwritten');
test.native.status = 1;
test.item.onEnterFrame();
assert.equal(test.item.ItemText.text, 'Applying...');
test.native.status = 2;
test.native.scale = 4;
test.item.onEnterFrame();
assert.equal(test.item.State, 3);
assert.equal(test.item.HasChanged(), false, 'A separately persisted subtitle change triggered stock options save');
assert.equal(test.item.SubtitlePending, false);
test.item.Decrement();
assert.deepEqual(test.calls.filter(c => c[0] === 'Helen_SubtitleChange'), [['Helen_SubtitleChange', 3], ['Helen_SubtitleChange', 2]]);
test.item.Destroy();
test.item.Destroy();
assert.equal(test.calls.filter(c => c[0] === 'Helen_SubtitleClose').length, 1);
test.native.status = 2;
test.native.scale = 2;
test.item.onEnterFrame();
assert.equal(test.item.State, 3, 'Closed context consumed a late result');

const busy = initialize(source, 2);
busy.native.submit = 1;
busy.item.Increment();
assert.equal(busy.item.State, 2);
assert.equal(busy.item.SubtitlePending, false);
busy.item.onEnterFrame();
assert.equal(busy.calls.filter(c => c[0] === 'Helen_SubtitleChange').length, 1, 'Busy automatically retried');
for (const [mouse, wanted] of [[-1, 1], [1, 3]]) {
    const clicked = initialize(source, 2);
    clicked.item._xmouse = mouse;
    clicked.item.RunAction(true);
    assert.deepEqual(clicked.calls.filter(c => c[0] === 'Helen_SubtitleChange'), [['Helen_SubtitleChange', wanted]], 'Actual mouse dispatch selected the wrong arrow');
}
const wrapped = initialize(source, 8);
wrapped.item.RunAction(false);
assert.deepEqual(wrapped.calls.filter(c => c[0] === 'Helen_SubtitleChange'), [['Helen_SubtitleChange', 0]], 'Keyboard cycle did not wrap');
const defaults = initialize(source, 1);
defaults.item.SetDefault();
assert.deepEqual(defaults.calls.filter(c => c[0] === 'Helen_SubtitleChange'), [['Helen_SubtitleChange', 3]], 'Default bypassed the policy-derived XL state');
for (const bad of [undefined, NaN, 3, -1]) {
    const invalid = initialize(source, bad);
    invalid.item.Increment();
    assert.equal(invalid.item.ItemText.text, 'Unavailable');
    assert.equal(invalid.calls.filter(c => c[0] === 'Helen_SubtitleChange').length, 0);
}
for (const status of [0, 3, 4, 5, undefined]) {
    const failed = initialize(source, 2);
    failed.item.Increment();
    failed.native.status = status;
    failed.item.onEnterFrame();
    assert.equal(failed.item.SubtitleReady, false);
    assert.equal(failed.item.State, 2);
}
const mismatch = initialize(source, 2);
mismatch.item.Increment();
mismatch.native.status = 2;
mismatch.native.scale = 8;
mismatch.item.onEnterFrame();
assert.equal(mismatch.item.SubtitleReady, false, 'Mismatched readback was accepted');
const stock = create(source);
stock.item.Init('Stock', 'Off', 'On');
stock.item.Decrement();
assert.equal(stock.item.State, 0);
assert.ok(stock.calls.some(c => c[0] === 'FE_SetStock' && c[1] === 0));
assert.equal(stock.calls.filter(c => c[0].startsWith('Helen_')).length, 0);
assert.equal(stock.item.HasChanged(), true, 'Stock options lost dirty tracking');
for (const flag of [0, false, undefined, 2]) {
    const disabled = initialize(source, 2);
    disabled.native.subtitles = flag;
    disabled.item.UpdateLRMarkers();
    disabled.item.Increment();
    assert.equal(disabled.item.Label._alpha, 40);
    assert.equal(disabled.item.ItemText._alpha, 40);
    assert.equal(disabled.item.LeftClicker._visible, false);
    assert.equal(disabled.item.RightClicker._visible, false);
    assert.equal(disabled.calls.filter(c => c[0] === 'Helen_SubtitleChange').length, 0, 'Disabled row submitted a change');
    disabled.native.subtitles = true;
    disabled.item.UpdateLRMarkers();
    assert.equal(disabled.item.Label._alpha, 100);
    disabled.item.Increment();
    assert.equal(disabled.calls.filter(c => c[0] === 'Helen_SubtitleChange').length, 1);
}
console.log('BATMAN_LIVE_SUBTITLE_FRONTEND_PASS');
