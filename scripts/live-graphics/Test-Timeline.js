const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const events = [];
const actual = [0,1,0,0,0,0,0,0,0,0,0,0,800,600,0];
const modes = [1280,720,1920,1080];
const facts = [1920,1040,800,600,0,1920,1080];
const external = {call(name,...args) {
    if (name.startsWith('Helen_GraphicsRead_')) return actual[Number(name.slice(19))];
    if (name === 'Helen_GraphicsModesCapture') return modes.length;
    if (name === 'Helen_GraphicsModesValue') return modes[args[0]];
    if (name === 'Helen_GraphicsWindowCapture') return facts.length;
    if (name === 'Helen_GraphicsWindowValue') return facts[args[0]];
    if (name === 'Helen_GraphicsClose') { events.push('close'); return 3; }
    assert.equal(name,'FE_SetActiveScreenName');
    assert.deepEqual(args,['Graphics Options']);
    events.push('active');
}};
const methods = vm.createContext({flash:{external:{ExternalInterface:external}}});
vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),methods);
for (const fragment of ['GraphicsReadMethods','GraphicsDraftMethods','GraphicsRowMethods','GraphicsScreenMethods','GraphicsCatalogMethods','GraphicsResolutionMethods']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,fragment+'.as.inc'),'utf8'),methods);
}
/** @brief Supplies actual controller fragments at the fixture class boundary; the generated private factory has separate round-trip coverage. */
function Controller() {}
Controller.prototype = methods;
methods.CreateResolutionPolicy = () => methods.BatmanPolicy.ResolutionPolicy;
const navigation = [];
const screen = vm.createContext({flash:{external:{ExternalInterface:external}},rs:{ui:{LiveGraphicsController:Controller}},
    _root:{TriggerEvent(name) { assert.equal(name,'Options'); events.push('options'); }},
    FLAG_OPTIONS:32,Title:{text:''},Init() { events.push('init'); },
    AddItem(row,...links) { navigation.push({row:row.Id,links}); },ReUpdate() { events.push('refresh'); },
    ReturnFromScreen() { events.push('return'); }});
for (let row = 1; row <= 15; row++) screen['GraphicsRow'+row] = {Id:row,Update() {
    assert.equal(screen.GraphicsOptionsController.InitializationComplete,true);
    assert.equal(navigation.length,15,'Navigation must be registered before row refresh');
}};
let timeline = fs.readFileSync(path.join(__dirname,'GraphicsTimeline.as.inc'),'utf8');
if (process.argv[3]) {
    const recovered = fs.readFileSync(process.argv[3],'utf8');
    const cancelStart = recovered.indexOf('function CancelScreen()');
    assert.ok(cancelStart >= 0);
    const bodyStart = recovered.indexOf('{',cancelStart);
    let end = bodyStart + 1;
    let depth = 1;
    for (; depth && end < recovered.length; end++) {
        if (recovered[end] === '{') depth++;
        if (recovered[end] === '}') depth--;
    }
    assert.equal(depth,0);
    const timelineStart = recovered.indexOf('flash.external.ExternalInterface.call("FE_SetActiveScreenName","Graphics Options");');
    assert.ok(timelineStart > end);
    timeline = recovered.slice(cancelStart,end) + '\n' + recovered.slice(timelineStart);
}
vm.runInContext(timeline,screen);
assert.deepEqual(events,['active','init','options','refresh']);
for (let row = 1; row <= 15; row++) assert.deepEqual(navigation[row-1],{row,links:[(row+13)%15,row%15,-1,-1]});
assert.equal(screen.GraphicsOptionsController.GetResolutionLabel(),'800 x 600');
assert.equal(screen.Title.text,'Graphics Options');
assert.equal(screen.BackScreen,'OptionsMenu');
assert.equal(screen._rotation,-2);
screen.onEnterFrame();
screen.CancelScreen();
assert.deepEqual(events,['active','init','options','refresh','close','return']);
assert.equal(screen.GraphicsOptionsController,undefined);
console.log('GRAPHICS_TIMELINE_PASS');
