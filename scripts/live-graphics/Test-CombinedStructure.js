const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2]);
const xml = fs.readFileSync(path.join(root,'MainV2.xml'),'utf8');
assert.ok(/type="DefineSpriteTag"[^>]*spriteId="600"/.test(xml));
assert.ok(xml.includes('name="SubtitleSize"'),'Combined structure must retain the dedicated subtitle row');
for (const relative of ['DefineSprite_359_ScreenOptionsAudio/frame_1/DoAction.as','DefineSprite_359_ScreenOptionsAudio/frame_1/PlaceObject2_290_List_Template_61/CLIPACTIONRECORD onClipEvent(load).as','DefineSprite_600_ScreenOptionsGraphics/frame_1/DoAction.as']) {
    assert.ok(fs.existsSync(path.join(root,'MainV2-scripts',relative)),relative);
}
console.log('BATMAN_COMBINED_STRUCTURE_PASS');
