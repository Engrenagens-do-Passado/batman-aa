const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
assert.ok(process.argv[2] && fs.existsSync(process.argv[2]), 'Require an assembled or decompiled graphics controller');
const source = fs.readFileSync(process.argv[2], 'utf8');
let status = 1;
let observations = 0;
let closed = 0;
let request;
const fullscreenModes = [1920,1080,1280,720];
const windowFacts = [1920,1080,1920,1080,0,1920,1080];
let catalogCaptures = 0;
const actual = [0,1,2,0,0,0,0,0,0,0,1,0,1920,1080,0];
const context = vm.createContext({flash: {external: {ExternalInterface: {call(name,...values) {
    if (name.startsWith('Helen_GraphicsRead_')) return actual[Number(name.slice(19))];
    if (name === 'Helen_GraphicsModesCapture') { catalogCaptures++; return fullscreenModes.length; }
    if (name === 'Helen_GraphicsWindowCapture') { catalogCaptures++; return windowFacts.length; }
    if (name === 'Helen_GraphicsModesValue') return fullscreenModes[values[0]];
    if (name === 'Helen_GraphicsWindowValue') return windowFacts[values[0]];
    if (name === 'Helen_GraphicsApply') { request = values; return 0; }
    if (name === 'Helen_GraphicsStatus') { observations++; return status; }
    assert.equal(name,'Helen_GraphicsClose'); closed++; return 3;
}}}}});
// Native Scaleform callables are not required to provide Function.apply.
context.flash.external.ExternalInterface.call.apply = undefined;
// Executes actual method bodies recovered from source or FFDec, not a rewritten model of their behavior.
const pattern = /(?:function\s+(\w+)|\.(\w+)\s*=\s*function)\s*\(([^)]*)\)/g;
for (let match; (match = pattern.exec(source));) {
    const name = match[1] || match[2];
    const start = source.indexOf('{', pattern.lastIndex);
    let end = start + 1;
    let depth = 1;
    for (; depth && end < source.length; end++) {
        if (source[end] === '{') depth++;
        if (source[end] === '}') depth--;
    }
    assert.equal(depth,0);
    assert.equal(context[name],undefined,'Duplicate emitted method ' + name);
    context[name] = vm.runInContext('(function(' + match[3] + '){' + source.slice(start + 1,end - 1) + '})',context);
    pattern.lastIndex = end;
}
assert.equal(typeof context.InitializeGraphicsScreen,'function');
assert.equal(typeof context.CreateResolutionPolicy,'function','Generated controller must embed its compiled pack policy');
const resolutionPolicy = context.CreateResolutionPolicy();
assert.equal(context.BatmanPolicy,undefined,'Embedded policy must not publish its namespace globally');
assert.notEqual(context.CreateResolutionPolicy(),resolutionPolicy,'Each controller policy owns a fresh lexical scope');
assert.deepEqual(Array.from(resolutionPolicy.Windowed(640,480,777,555,0),mode => [mode.Width,mode.Height]),[[640,480],[777,555]]);
assert.deepEqual(Array.from(resolutionPolicy.Fullscreen([1920,1080,1280,720,1920,1080]),mode => [mode.Width,mode.Height]),[[1280,720],[1920,1080]]);
const screen = {ReUpdate() {}};
for (let row = 1; row <= 15; row++) screen['GraphicsRow' + row] = {Update() {
    assert.equal(context.InitializationComplete,true,'Resolution state must exist before the first row update');
}};
context.InitializeGraphicsScreen(screen,14335,resolutionPolicy);
assert.equal(context.GetResolutionLabel(),'1920 x 1080');
assert.equal(context.SetGraphicsFullscreen(1),true);
assert.equal(context.SetResolutionIndex(0),true);
assert.equal(context.GetResolutionLabel(),'1280 x 720');
assert.equal(context.SetGraphicsFullscreen(0),true);
assert.equal(context.GetResolutionLabel(),'1920 x 1080','Windowed pair survives the fullscreen draft visit');
assert.equal(context.CanApply(),false,'Returning to baseline clears local mode-switch changes');
assert.equal(catalogCaptures,2,'Draft mode changes must not recapture native catalogs');
screen.onEnterFrame();
assert.equal(observations,0);
context.DecrementSetting(4);
assert.equal(context.GraphicsDraft[2],1);
context.SetDetailPreset(2);
assert.deepEqual(Array.from(context.GraphicsDraft.slice(3,10)),[1,1,1,1,1,1,0]);
assert.equal(context.ApplyChanges(),true);
assert.equal(request.length,30);
assert.deepEqual(request,[14335,...actual.slice(0,14),0,1,1,1,1,1,1,1,1,0,1,0,1920,1080,0]);
screen.onEnterFrame();
assert.equal(context.GraphicsPending,true);
actual.splice(0,14,...request.slice(15,29)); status = 2;
screen.onEnterFrame();
assert.equal(context.CanApply(),false);
assert.equal(context.GetDetailLevelInitialIndex(),2);
context.Destroy(); context.Destroy();
assert.equal(closed,1);
console.log('GRAPHICS_COMPILED_CONTROLLER_PASS');
