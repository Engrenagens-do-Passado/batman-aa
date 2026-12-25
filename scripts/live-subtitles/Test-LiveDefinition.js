const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

/** @brief Reads actual candidate declarations, so omitted bindings or a legacy backend fail the contract. */
function read(root, relative) {
    return JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
}

const root = path.resolve(process.argv[2]);
const buildRoot = path.join(root, 'builds/steam-goty-1.0');
const build = read(buildRoot, 'build.json');
assert.deepEqual(build.liveScripts, ['batman.subtitle.live']);
assert.equal(build.executable, 'ShippingPC-BmGame.exe');
assert.deepEqual(build.match, {fileSize: 38758728, sha256: '4DAC1F5E2AC6710B7378FDCE74601F616F4753E3756CB5FDA63C7519CC2EB028'});
assert.deepEqual(build.startupCommands, []);
assert.equal(build.startupScripts, undefined);
assert.equal(build.fileWriteRoutes, undefined, 'Subtitles must not own a graphics session route');
assert.deepEqual(build.persistentIniSettings, [{id: 'subtitle.font', root: 'documents', paths: [
    'Square Enix/Batman Arkham Asylum GOTY/BmGame/Config/BmEngine.ini',
    'Square Enix/Batman Arkham Asylum GOTY/BmGame/Config/BmGame.ini'
], section: 'Engine.HUD', key: 'ConsoleFontSize'}]);
assert.deepEqual(build.externalInterface, {
    id: 'batman.menu', kind: 'x86-vtable',
    arguments: {recordSize: 16, tagOffset: 0, tagWidth: 4, numberOffset: 8, numberTag: 3, undefinedTag: 0},
    result: {recordSize: 16, tagOffset: 0, tagWidth: 1, numberOffset: 4, numberTag: 3, undefinedTag: 0},
    resultOffset: 2524, originalMethodIndex: 1
});
const pack = read(root, 'pack.json');
assert.equal(pack.id, 'batman-aa-live-subtitles');
assert.deepEqual(pack.builds, ['steam-goty-1.0']);
const hooks = read(buildRoot, 'hooks.json');
const preferences = ['Enabled', 'Names', 'Colors', 'Background'];
const slots = preferences.map(name => 'caption.' + name.toLowerCase());
assert.deepEqual(hooks.runtimeSlots, [{id: 'subtitle.scale', type: 'float32', initialValue: 4},
    ...slots.map((id, i) => ({id, type: 'float32', initialValue: i === 3 ? 4 : 1}))]);
assert.deepEqual(hooks.stateObservers, []);
assert.equal(hooks.hooks.length, 2);
const scale = hooks.hooks[0];
assert.equal(scale.rva, '0x006B00DA');
assert.equal(scale.expectedBytes, 'D9E8D9542404D91C24');
assert.equal(scale.overwriteLength, 9);
assert.equal(scale.resumeOffsetFromTarget, 45);
assert.deepEqual(scale.blob.relocations.map(item => [item.offset, item.encoding, item.source]), [
    [2, 'abs32', {kind: 'runtime-slot', slot: 'subtitle.scale'}],
    [36, 'abs32', {kind: 'runtime-slot', slot: 'subtitle.scale'}],
    [58, 'rel32', {kind: 'hook-resume'}]
]);
const menu = hooks.hooks[1];
assert.equal(menu.id, 'batman.menu.shared');
assert.equal(menu.shared, true);
assert.equal(menu.requiresLiveInterface, 'batman.menu');
assert.equal(menu.rva, '0x015FD9D0');
assert.equal(menu.expectedBytes, '8B118B5204');
assert.equal(menu.overwriteLength, 5);
assert.equal(menu.resumeOffsetFromTarget, 5);
assert.deepEqual(menu.blob.relocations, [
    {offset: 1, encoding: 'abs32', source: {kind: 'module-export', module: 'HelenGameHook.dll', export: 'HelenMenuDispatch'}},
    {offset: 6, encoding: 'rel32', source: {kind: 'hook-resume'}}
]);
const profile = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
assert.equal(profile.id, build.liveScripts[0]);
assert.equal(profile.packId, pack.id);
assert.equal(profile.buildId, build.id);
assert.equal(profile.source, 'scripts/handler.js');
assert.deepEqual(profile.menu, {interface: 'batman.menu', bindings: [
    {name: 'Helen_SubtitleRead', kind: 'read-scalar', target: 'subtitle.scale'},
    {name: 'Helen_SubtitleChange', kind: 'submit', target: 'subtitle.change'},
    {name: 'Helen_SubtitleStatus', kind: 'status'},
    {name: 'Helen_SubtitleClose', kind: 'cancel'},
    ...preferences.flatMap((name, i) => [
        {name: 'Helen_Caption' + name + 'Read', kind: 'read-scalar', target: slots[i]},
        {name: 'Helen_Caption' + name + 'Change', kind: 'submit', target: slots[i]}
    ])
]});
assert.deepEqual(profile.events.map(event => event.id), [23, 24, 41, 42, 43, 44]);
for (const [i, slot] of slots.entries()) {
    const maximum = i === 3 ? 4 : 1;
    const event = profile.events[i + 2];
    assert.equal(event.name, slot);
    assert.deepEqual(event.inputs, [{minimum: 0, maximum, integerOnly: true}]);
    assert.deepEqual(event.outputs, event.inputs);
    assert.deepEqual(event.target, {kind: 'scalar', slot, minimum: 0, maximum});
}
assert.deepEqual(profile.events[0].target, {kind: 'persistent-ini-scalar', setting: 'subtitle.font', slot: 'subtitle.scale', minimum: 5, maximum: 10, scalarMinimum: 1, scalarMaximum: 8});
assert.deepEqual(profile.events[1].initialize, {kind: 'persistent-ini', setting: 'subtitle.font'});
assert.deepEqual(profile.events[1].target, {kind: 'scalar', slot: 'subtitle.scale', minimum: 1, maximum: 8});
console.log('PASS: live subtitle declarations bind the dedicated menu, persistent setting and scale slot without a legacy backend.');
