const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.resolve(process.argv[2]);
const sprite = process.argv[3];
const character = process.argv[4];
const screenPath = path.join(root, 'DefineSprite_' + sprite + '_ScreenOptionsAudio', 'frame_1');
const frame = fs.readFileSync(path.join(screenPath, 'DoAction.as'), 'utf8');
const rows = [];
const context = vm.createContext({
    Subtitles: 'Subtitles', VolumeSFX: 'VolumeSFX', VolumeMusic: 'VolumeMusic', VolumeDialogue: 'VolumeDialogue', SubtitleSize: 'SubtitleSize',
    Init() {}, AddItem(...args) { rows.push(args); },
    flash: {external: {ExternalInterface: {call(name) { assert.equal(name, 'FE_SetActiveScreenName'); }}}},
    _root: {TriggerEvent(name) { assert.equal(name, 'Options'); }}
});
vm.runInContext(frame, context, {timeout: 1000});
assert.deepEqual(rows, [
    ['Subtitles', 4, 1, -1, -1], ['VolumeSFX', 0, 2, -1, -1], ['VolumeMusic', 1, 3, -1, -1],
    ['VolumeDialogue', 2, 4, -1, -1], ['SubtitleSize', 3, 0, -1, -1]
], 'Dedicated row is absent or navigation does not include all five controls');
const clip = fs.readFileSync(path.join(screenPath, 'PlaceObject2_' + character + '_List_Template_61', 'CLIPACTIONRECORD onClipEvent(load).as'), 'utf8');
const body = /^\s*onClipEvent\(load\)\s*\{([\s\S]*)\}\s*$/.exec(clip);
assert.ok(body, 'Missing dedicated row load action');
const initialized = [];
vm.runInNewContext(body[1], {Init(...args) { initialized.push(args); }}, {timeout: 1000});
assert.deepEqual(initialized, [['SubtitleSize', 'Small', 'Medium', 'Large', 'XL', 'XXL', 'XXXL']]);
console.log('BATMAN_LIVE_SUBTITLE_ROW_ASSETS_PASS');
