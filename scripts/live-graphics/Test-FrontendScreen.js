const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = path.join(__dirname, 'GraphicsScreenMethods.as.inc');
assert.ok(fs.existsSync(source), 'Graphics screen lifecycle must own frame observation and close');
let status = 1;
let reads = 0;
let closes = 0;
let observations = 0;
let refreshes = 0;
let stockFrames = 0;
let captures = 0;
const native = [0,1,0,0,0,0,0,0,0,0,0,0,1920,1080,0];
const context = vm.createContext({flash: {external: {ExternalInterface: {call(name) {
    if (name.startsWith('Helen_GraphicsRead_')) { reads++; return native[Number(name.slice(19))]; }
    if (name === 'Helen_GraphicsModesCapture' || name === 'Helen_GraphicsWindowCapture') { captures++; return undefined; }
    if (name === 'Helen_GraphicsStatus') { observations++; return status; }
    if (name === 'Helen_GraphicsClose') { closes++; return 3; }
    assert.equal(name, 'Helen_GraphicsApply'); return 0;
}}}}});
vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),context);
for (const file of ['GraphicsReadMethods.as.inc','GraphicsDraftMethods.as.inc','GraphicsScreenMethods.as.inc','GraphicsCatalogMethods.as.inc','GraphicsResolutionMethods.as.inc']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),context);
}
const screen = {ReUpdate() { refreshes++; }, onEnterFrame() { assert.equal(this,screen); stockFrames++; }};
const originalFrame = screen.onEnterFrame;
const updates = Array(15).fill(0);
for (let row = 1; row <= 15; row++) screen['GraphicsRow' + row] = {Update() { updates[row - 1]++; }};
assert.throws(() => context.InitializeGraphicsScreen({},14335));
assert.equal(reads,0,'Invalid screen must fail before reading native state');
assert.throws(() => context.InitializeGraphicsScreen(screen,14335),/Missing graphics resolution policy/);
assert.equal(reads,0,'Missing policy must fail before native reads or screen ownership');
context.InitializeGraphicsScreen(screen,14335,context.BatmanPolicy.ResolutionPolicy);
assert.equal(reads,15);
assert.equal(captures,2);
assert.equal(context.InitializationComplete,true);
assert.equal(context.WindowedResolutionAvailable,false);
assert.equal(context.FullscreenResolutionAvailable,false);
assert.equal(context.GraphicsSnapshot.Ready,true,'Catalog failure must not suppress scalar state');
assert.deepEqual(updates,Array(15).fill(1));
screen.onEnterFrame(); screen.onEnterFrame();
assert.equal(stockFrames,2);
assert.equal(observations,0,'Idle frames must not poll native state or status');
assert.equal(reads,15);
assert.equal(captures,2,'Idle frames must not retry unavailable catalogs');
assert.throws(() => context.InitializeGraphicsScreen(screen,14335));
context.SetGraphicsDraftValue(3,1); context.SubmitGraphicsDraft();
screen.onEnterFrame();
assert.equal(observations,1);
assert.equal(refreshes,1,'Pending unchanged frames need no row refresh');
native[3] = 1; status = 2; screen.onEnterFrame();
assert.equal(context.GraphicsBaseline[3],1);
assert.equal(refreshes,2);
assert.deepEqual(updates,Array(15).fill(2));
screen.onEnterFrame();
assert.equal(observations,2);
context.Destroy(); context.Destroy();
assert.equal(closes,1);
assert.equal(screen.onEnterFrame,originalFrame);
assert.equal(screen.GraphicsOptionsController,undefined);
screen.onEnterFrame();
assert.equal(observations,2);
assert.equal(context.GraphicsClosed,true);
console.log('GRAPHICS_FRONTEND_SCREEN_PASS');
