const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2];
assert.ok(root,'Require the fresh live graphics structure output');
const scripts = path.join(root,'MainV2-scripts');
const frame = fs.readFileSync(path.join(scripts,'DefineSprite_600_ScreenOptionsGraphics/frame_1/DoAction.as'),'utf8');
assert.ok(frame.includes('class rs.ui.LiveGraphicsController'));
assert.ok(frame.includes('InitializeGraphicsScreen(this,14335,'));
assert.ok(!frame.includes('BatmanGraphicsOptionsController'));
assert.ok(!frame.includes('Helen_Graphics_'));
for (let row = 1; row <= 15; row++) {
    const depth = 149 - row * 8;
    const script = fs.readFileSync(path.join(scripts,`DefineSprite_600_ScreenOptionsGraphics/frame_1/PlaceObject2_290_List_Template_${depth}/CLIPACTIONRECORD onClipEvent(load).as`),'utf8');
    assert.ok(script.includes('GraphicsOptionsController'));
    assert.ok(frame.includes(`this.AddItem(GraphicsRow${row},`));
}
const xml = fs.readFileSync(path.join(root,'MainV2.xml'),'utf8');
assert.ok(/type="DefineSpriteTag"[^>]*spriteId="600"/.test(xml),'Graphics sprite 600 must exist');
assert.ok(xml.includes('ScreenOptionsGraphics'));
assert.equal(fs.readFileSync(path.join(scripts,'DefineSprite_600_ScreenOptionsGraphics/frame_15/DoAction.as'),'utf8').trim(),'stop();');
console.log('GRAPHICS_LIVE_STRUCTURE_PASS');
