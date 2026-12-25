const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {buildProfile} = require('./Build-Profile.js');

const source = fs.readFileSync(path.join(__dirname, 'GraphicsReadMethods.as.inc'), 'utf8');
const profile = buildProfile('ab'.repeat(32), 'HelenHook.Script.' + '12'.repeat(16));
const names = new Set(profile.menu.bindings.filter(binding => binding.kind === 'read-owner-state').map(binding => binding.name));
const native = [0,1,5,1,1,0,0,0,1,0,2,0,1920,1080,1];
const calls = [];
const context = vm.createContext({
    getTimer() { throw new Error('Graphics reads must not use a timer'); },
    setInterval() { throw new Error('Graphics reads must not schedule retries'); },
    flash: {external: {ExternalInterface: {call(name, ...args) {
        assert(names.has(name), 'Frontend called an unapproved read: ' + name);
        assert.equal(args.length, 0);
        calls.push(name);
        return native[Number(name.slice('Helen_GraphicsRead_'.length))];
    }}}}
});
vm.runInContext(source, context, {timeout: 1000});
let state = context.CaptureGraphicsReadState();
assert.deepEqual(Array.from(state.Values), native);
assert.equal(state.Ready, true);
assert.deepEqual(calls, [...names]);
calls.length = 0;
native[12] = undefined;
state = context.CaptureGraphicsReadState();
assert.equal(state.Ready, false);
assert.equal(state.Available[12], false);
assert.equal(state.Values[12], undefined);
assert.equal(state.Values[3], 1);
assert.equal(state.Available[3], true);
assert.equal(calls.length, 15, 'Each explicit capture reads each source once');
native[12] = 2560;
assert.equal(context.CaptureGraphicsReadState().Values[12], 2560);
for (const invalid of [null, '1', false, NaN, Infinity, -1, 0.5, 4]) {
    native[2] = invalid;
    state = context.CaptureGraphicsReadState();
    assert.equal(state.Available[2], false);
    assert.equal(state.Values[2], undefined);
    assert.equal(state.Values[12], 2560);
}
native[2] = 0;
state = context.CaptureGraphicsReadState();
assert.equal(state.Available[2], true, 'Zero is a real native menu value, not missing state');
assert.equal(state.Values[2], 0);
assert.equal(state.Ready, true);
state.Values[3] = 0;
assert.equal(context.CaptureGraphicsReadState().Values[3], 1, 'Captures must own independent storage');
console.log('GRAPHICS_FRONTEND_READS_PASS');
