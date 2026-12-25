const assert = require('node:assert/strict');
const fs = require('node:fs');
const {buildProfile} = require('./Build-Profile.js');

const hash = 'ab'.repeat(32);
const container = 'HelenHook.Script.' + '12'.repeat(16);
const profile = buildProfile(hash, container);
assert.equal(profile.id, 'batman.graphics.live');
assert.equal(profile.packId, 'batman-aa-live-graphics');
assert.equal(profile.buildId, 'steam-goty-1.0');
assert.equal(profile.workerSha256, hash);
assert.equal(profile.containerName, container);
assert.equal(profile.menu.interface, 'batman.menu');
assert.equal(profile.menu.bindings.length, 22);
for (let field = 0; field < 15; ++field) {
    assert.deepEqual(profile.menu.bindings[field], {
        name: 'Helen_GraphicsRead_' + field, kind: 'read-owner-state', target: 'graphics.apply', field
    });
}
assert.deepEqual(profile.menu.bindings.slice(15), [
    {name: 'Helen_GraphicsApply', kind: 'submit', target: 'graphics.apply'},
    {name: 'Helen_GraphicsStatus', kind: 'status'},
    {name: 'Helen_GraphicsClose', kind: 'cancel'},
    {name: 'Helen_GraphicsModesCapture', kind: 'capture-owner-catalog', target: 'graphics.apply', field: 0},
    {name: 'Helen_GraphicsModesValue', kind: 'read-owner-catalog', target: 'graphics.apply', field: 0},
    {name: 'Helen_GraphicsWindowCapture', kind: 'capture-owner-catalog', target: 'graphics.apply', field: 1},
    {name: 'Helen_GraphicsWindowValue', kind: 'read-owner-catalog', target: 'graphics.apply', field: 1}
]);
assert.equal(profile.events.length, 1);
const event = profile.events[0];
assert.equal(event.id, 31);
assert.equal(event.name, 'graphics.apply');
assert.deepEqual(event.target, {kind: 'owner-transaction', recipe: 'graphics.apply'});
assert.equal(event.inputs.length, 30);
assert.equal(event.outputs.length, 16);
assert.deepEqual(event.inputs[0], {minimum: 0, maximum: 14335, integerOnly: true});
assert.deepEqual(event.outputs[0], {minimum: 0, maximum: 30719, integerOnly: true});
const maxima = [1,1,5,1,1,1,1,1,1,1,2,1,2147483647,2147483647];
for (let field = 0; field < 14; ++field) {
    const constraint = {minimum: field >= 12 ? 1 : 0, maximum: maxima[field], integerOnly: true};
    assert.deepEqual(event.inputs[1 + field], constraint);
    assert.deepEqual(event.inputs[15 + field], constraint);
}
assert.deepEqual(event.inputs[29], {minimum: 0, maximum: 2, integerOnly: true});
assert.deepEqual(event.outputs[3], {minimum: 1, maximum: 16, integerOnly: true});
assert.deepEqual(event.outputs[15], event.inputs[29]);
assert.equal(profile.events[0].initialize, undefined);
assert.equal(profile.startupScripts, undefined);
assert.throws(() => buildProfile('0', container));
assert.throws(() => buildProfile(hash, 'existing'));
profile.events[0].inputs[1].maximum = 999;
assert.equal(buildProfile(hash, container).events[0].inputs[1].maximum, 1, 'Profiles must not share mutable contracts');
if (process.argv[2]) {
    const generated = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    const expected = buildProfile(generated.workerSha256, generated.containerName);
    assert.deepEqual(generated, expected);
}
console.log('GRAPHICS_PROFILE_PASS');
