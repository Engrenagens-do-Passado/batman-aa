const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const directory = process.argv[2];
const profile = JSON.parse(fs.readFileSync(path.join(__dirname, 'profile-template.json'), 'utf8'));
const hooks = JSON.parse(fs.readFileSync(path.join(__dirname, 'pack/builds/steam-goty-1.0/hooks.json'), 'utf8'));
const slots = new Map(hooks.runtimeSlots.map(slot => [slot.id, slot.initialValue]));
const bindings = new Map(profile.menu.bindings.map(binding => [binding.name, binding]));
let policy;
vm.runInNewContext(fs.readFileSync(process.argv[3], 'utf8'), {helen: {onEvent(callback) { policy = callback; }}});
let pending;
let closes = 0;
let returns = 0;
let status = 1;
let writes = 0;

/** @brief Simulates delayed native commit using the actual subtitle worker policy and declared menu targets. */
function dispatch(name, ...args) {
    if (name === 'FE_SetActiveScreenName') return assert.deepEqual(args, ['Accessibility']);
    const binding = bindings.get(name);
    assert.ok(binding, name);
    if (binding.kind === 'read-scalar') return slots.get(binding.target);
    if (binding.kind === 'cancel') {
        pending = undefined;
        closes++;
        return 3;
    }
    if (binding.kind === 'status') {
        assert.ok(pending);
        if (status === 2) slots.set(pending.slot, pending.value);
        if (status !== 1) pending = undefined;
        return status;
    }
    assert.equal(binding.kind, 'submit');
    assert.equal(pending, undefined);
    const event = profile.events.find(item => item.name === binding.target);
    const reply = policy(event.id, args);
    pending = {slot: event.target.slot, value: reply[reply.length - 1]};
    writes++;
    return 0;
}

/** @brief Reads compiled actions so missing or misidentified FFDec slots fail the round trip. */
function read(relative) {
    return fs.readFileSync(path.join(directory, relative), 'utf8');
}

const main = 'DefineSprite_393_ScreenMainPC/frame_1/';
const screen = 'DefineSprite_1018_ScreenAccessibility/frame_1/';
const action = '/CLIPACTIONRECORD onClipEvent(load).as';
const menu = read(main + 'DoAction.as').replace(/\s/g, '');
for (const [index, item] of ['Continue','Challenge','DLCChallenge','CharacterBio','CharacterViewer','OptionsGame','Accessibility','Exit'].entries()) {
    assert.ok(menu.includes('this.AddItem(' + item + ',' + ((index+7)%8) + ',' + ((index+1)%8) + ',-1,-1);'), item);
}
assert.match(read(main + 'PlaceObject2_117_GenericButton_52' + action), /GotoScreen\("Accessibility"\)/);
assert.match(read('ScreenAccessibility.as'), /registerClass\("ScreenAccessibility",\s*rs.ui.Screen\)/);
const flash = {external: {ExternalInterface: {call: dispatch}}};
const navigation = [];
const context = vm.createContext({flash, Title: {}, Init() {}, _root: {TriggerEvent() {}},
    AddItem(row, up, down) { navigation.push([row.RowIndex, up, down]); },
    ReturnFromScreen() { returns++; }});
const rows = [];
for (let index = 0; index < 5; ++index) {
    const row = vm.createContext({flash, _parent: context, Label: {}, ItemText: {}, LeftClicker: {}, RightClicker: {}});
    rows.push(row);
    context['CaptionRow' + index] = row;
    const source = read(screen + 'PlaceObject2_290_List_Template_' + (141 - index * 8) + action);
    vm.runInContext(source.slice(source.indexOf('{') + 1, source.lastIndexOf('}')), row);
}
vm.runInContext(read(screen + 'DoAction.as'), context);
assert.equal(context.BackScreenIndex, 6);
assert.equal(context.BackScreen, 'Main*');
assert.deepEqual(navigation, [[0,4,1],[1,0,2],[2,1,3],[3,2,4],[4,3,0]]);
assert.equal(writes, 0);
assert.deepEqual(rows.map(row => row.State), [1,3,1,1,4]);

/** @brief Exercises the pending frame and rejects competing changes before readback. */
function change(index, choice) {
    const row = rows[index];
    const before = row.State;
    status = 1;
    row.RequestChoice(choice);
    assert.ok(pending);
    rows[0].Cycle();
    context.Tick();
    assert.equal(row.State, before);
    assert.equal(row.ItemText.text, 'Applying...');
    status = 2;
    context.Tick();
    assert.equal(row.State, choice);
    assert.equal(row.ItemText.text, row.Names[choice]);
}
change(0, 0);
rows[1].Increment();
assert.equal(writes, 1);
change(0, 1);
change(2, 0);
rows[3].Decrement();
assert.equal(writes, 3);
change(2, 1);
change(3, 0);
for (const size of [0,1,2,3,4,5]) change(1, size);
for (const opacity of [0,1,2,3,4]) change(4, opacity);
rows[4].Increment();
assert.equal(pending, undefined);
status = 4;
rows[4].Decrement();
context.Tick();
assert.equal(rows[4].ItemText.text, 'Unavailable');
rows[0].Cycle();
context.CancelScreen();
context.CancelScreen();
context.Tick();
assert.equal(pending, undefined);
assert.equal(closes, 1);
assert.equal(returns, 1);
assert.equal(slots.get('caption.enabled'), 1);
console.log('BATMAN_ACCESSIBILITY_MENU_PASS');
