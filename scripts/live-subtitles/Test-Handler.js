const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

/** @brief Executes the actual compiled pack entry with only its registration API; no worker OS powers are emulated. */
function loadHandler(path) {
    let handler;
    let registrations = 0;
    const context = vm.createContext({helen: {onEvent(callback) {
        registrations++;
        handler = callback;
    }}});
    vm.runInContext(fs.readFileSync(path, 'utf8'), context, {timeout: 1000});
    assert.equal(registrations, 1, 'Pack must register exactly one live entry');
    assert.equal(typeof handler, 'function');
    return handler;
}

const handler = loadHandler(process.argv[2]);
const scales = [1, 1.5, 2, 4, 6, 8];
for (let state = 0; state < 6; state++) {
    const input = Object.freeze([state]);
    assert.deepEqual(Array.from(handler(23, input)), [state + 5, scales[state]]);
    assert.deepEqual(Array.from(handler(24, Object.freeze([1, state + 5]))), [scales[state]]);
    assert.deepEqual(input, [state], 'Handler mutated caller-owned input');
}
assert.deepEqual(Array.from(handler(24, [0, 0])), [4], 'Absent saved state must choose the approved XL default');
for (const id of [9, 17, 0, 25, NaN, 23.5]) {
    assert.throws(() => handler(id, [3]), undefined, 'Subtitle pack exposed a foreign event');
}
for (const values of [[], [0, 1], [-1], [6], [1.5], [NaN], [Infinity], ['3']]) {
    assert.throws(() => handler(23, values), undefined, 'Subtitle change accepted invalid arity/state');
}
for (const values of [[], [0], [0, 0, 0], [0, 7], [2, 7], [1, 4], [1, 11], [1, 5.5], [1, NaN], ['1', 7]]) {
    assert.throws(() => handler(24, values), undefined, 'Saved-state input was silently repaired');
}
for (const id of [41, 42, 43, 44]) {
    const maximum = id === 44 ? 4 : 1;
    for (let choice = 0; choice <= maximum; choice++) {
        assert.deepEqual(Array.from(handler(id, Object.freeze([choice]))), [choice]);
    }
    for (const bad of [[], [0, 1], [-1], [maximum + 1], [0.25], ['1'], [NaN], [Infinity]]) {
        assert.throws(() => handler(id, bad));
    }
}
const previous = handler(23, [3]);
previous[0] = 100;
assert.deepEqual(Array.from(handler(23, [3])), [8, 4], 'Replies alias mutable state across invocations');
console.log('BATMAN_LIVE_SUBTITLE_HANDLER_PASS');
