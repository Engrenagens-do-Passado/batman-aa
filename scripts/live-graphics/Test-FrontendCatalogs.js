const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {buildProfile} = require('./Build-Profile.js');
const fragment = path.join(__dirname,'GraphicsCatalogMethods.as.inc');
assert.ok(fs.existsSync(fragment),'The frontend must consume approved native catalogs');
const policySource = fs.readFileSync(process.argv[2],'utf8');
const bindings = buildProfile('ab'.repeat(32),'HelenHook.Script.'+'12'.repeat(16)).menu.bindings;

/** @brief Runs actual AS-compatible methods and compiled TypeScript against the exact approved catalog callback contract. */
function initialize(modes, facts, modeCount) {
    if (arguments.length < 3) modeCount = modes.length;
    const calls = [];
    const context = vm.createContext({flash:{external:{ExternalInterface:{call(name,...args) {
        const binding = bindings.find(entry => entry.name === name);
        assert.ok(binding, 'Unapproved callback ' + name);
        calls.push({name,args});
        const values = binding.field === 0 ? modes : facts;
        if (binding.kind === 'capture-owner-catalog') {
            assert.equal(args.length,0);
            return binding.field === 0 ? modeCount : values.length;
        }
        assert.equal(binding.kind,'read-owner-catalog');
        assert.equal(args.length,1);
        return values[args[0]];
    }}}}});
    vm.runInContext(policySource,context);
    vm.runInContext(fs.readFileSync(fragment,'utf8'),context);
    context.InitializeGraphicsCatalogs(context.BatmanPolicy.ResolutionPolicy);
    return {context,calls};
}

const complete = initialize([1920,1080,1280,720],[1024,768,777,555,0,1920,1080]);
assert.equal(complete.context.FullscreenResolutionAvailable,true);
assert.equal(complete.context.WindowedResolutionAvailable,true);
assert.deepEqual(Array.from(complete.context.FullscreenResolutionModes,mode => mode.Label),['1280 x 720','1920 x 1080']);
assert.deepEqual(Array.from(complete.context.WindowedResolutionModes,mode => mode.Label),['640 x 480','777 x 555','800 x 600','1024 x 768']);
assert.equal(complete.context.DesktopActualWidth,1920);
assert.equal(complete.context.DesktopActualHeight,1080);
assert.equal(complete.calls.length,13,'Two captures and exactly eleven indexed reads');
assert.throws(() => complete.context.InitializeGraphicsCatalogs(complete.context.BatmanPolicy.ResolutionPolicy));
assert.equal(complete.calls.length,13,'Repeated initialization cannot silently recapture');
const partial = initialize([1920,undefined],[1024,768,777,555,0,1920,1080]);
assert.equal(partial.context.FullscreenResolutionAvailable,false);
assert.equal(partial.context.WindowedResolutionAvailable,true);
assert.equal(partial.context.FullscreenResolutionModes.length,0);
assert.notEqual(partial.context.FullscreenResolutionFailure,'');
const missingWindow = initialize([1280,720],[1024,768,0,555,0,1920,1080]);
assert.equal(missingWindow.context.FullscreenResolutionAvailable,true);
assert.equal(missingWindow.context.WindowedResolutionAvailable,false);
const empty = initialize([], [300,200,1920,1080,1,1920,1080]);
assert.equal(empty.context.FullscreenResolutionAvailable,true,'Successful empty catalog differs from failed capture');
assert.equal(empty.context.WindowedResolutionAvailable,true);
assert.equal(empty.context.WindowedResolutionModes.length,0);
for (const bad of [-1,1.5,131073,NaN,undefined,'2']) {
    const result = initialize([1280,720],[1024,768,777,555,0,1920,1080],bad);
    assert.equal(result.context.FullscreenResolutionAvailable,false);
    assert.equal(result.context.WindowedResolutionAvailable,true);
    assert.equal(result.calls.filter(call => call.name === 'Helen_GraphicsModesValue').length,0);
}
assert.equal(initialize([1280],[1024,768,777,555,0,1920,1080]).context.FullscreenResolutionAvailable,false);
assert.equal(initialize([],[1024,768,777,555,0,0,1080]).context.WindowedResolutionAvailable,false);
assert.equal(initialize([],[1024,768,777,555,0,1]).context.WindowedResolutionAvailable,false);
console.log('GRAPHICS_FRONTEND_CATALOGS_PASS');
