const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
assert.ok(process.argv[2] && fs.existsSync(process.argv[2]), 'Require the compiled resolution policy');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),context,{timeout:1000});
const policy = context.BatmanPolicy.ResolutionPolicy;

/** @brief Copies policy-owned dimensions across the VM boundary without depending on its sort or filtering implementation. */
function pairs(modes) { return Array.from(modes, mode => [mode.Width,mode.Height]); }

assert.deepEqual(pairs(policy.Windowed(1024,768,1600,900,0)),[[640,480],[800,600],[1024,768],[1600,900]]);
assert.deepEqual(pairs(policy.Windowed(1024,768,777,555,0)),[[640,480],[777,555],[800,600],[1024,768]]);
assert.deepEqual(pairs(policy.Windowed(640,480,640,480,0)),[[640,480]]);
assert.deepEqual(pairs(policy.Windowed(300,200,73,59,0)),[[73,59]]);
assert.deepEqual(pairs(policy.Windowed(300,200,1920,1080,1)),[], 'Fullscreen current size is not a remembered windowed size');
assert.deepEqual(pairs(policy.Windowed(1024,768,1920,1080,1)),[[640,480],[800,600],[1024,768]]);
const driver = Object.freeze([1920,1080,1280,720,1920,1080,800,600]);
assert.deepEqual(pairs(policy.Fullscreen(driver)),[[800,600],[1280,720],[1920,1080]]);
assert.deepEqual(pairs(policy.Fullscreen([])),[]);
assert.deepEqual(pairs(policy.Windowed(3840,2160,3840,2160,0)),[
    [640,480],[800,600],[1024,768],[1280,720],[1280,800],[1366,768],[1280,1024],[1600,900],
    [1680,1050],[1920,1080],[1920,1200],[2560,1080],[2560,1440],[2560,1600],[3440,1440],[3840,2160]
]);
assert.deepEqual(Array.from(driver),[1920,1080,1280,720,1920,1080,800,600]);
for (const bad of [0,-1,1.5,NaN,Infinity,2147483648,'1920',null]) {
    assert.throws(() => policy.Windowed(bad,1080,640,480,0));
    assert.throws(() => policy.Windowed(1920,bad,640,480,0));
    assert.throws(() => policy.Windowed(1920,1080,bad,480,0));
    assert.throws(() => policy.Windowed(1920,1080,640,bad,0));
    assert.throws(() => policy.Fullscreen([bad,720]));
}
for (const bad of [-1,2,0.5,NaN,'0']) assert.throws(() => policy.Windowed(1920,1080,640,480,bad));
assert.throws(() => policy.Fullscreen([1280]));
assert.throws(() => policy.Fullscreen(Array(131074).fill(640)));
const changed = policy.Windowed(640,480,640,480,0);
changed[0].Width = 99;
assert.deepEqual(pairs(policy.Windowed(640,480,640,480,0)),[[640,480]],'Returned choices must not share mutable policy storage');
assert.deepEqual(pairs(policy.Fullscreen([1200,600,900,800])),[[900,800],[1200,600]],'Equal-area choices use width as a deterministic tie break');
console.log('GRAPHICS_RESOLUTION_POLICY_PASS');
