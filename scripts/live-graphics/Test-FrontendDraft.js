const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let native = [0,1,0,0,0,0,0,0,0,0,0,0,1920,1080,0];
let status = 0;
let admission = 0;
const submissions = [];
let closes = 0;
const context = vm.createContext({flash: {external: {ExternalInterface: {call(name, ...values) {
    if (name.startsWith('Helen_GraphicsRead_')) return native[Number(name.slice(19))];
    if (name === 'Helen_GraphicsStatus') return status;
    if (name === 'Helen_GraphicsClose') { closes++; return 3; }
    assert.equal(name, 'Helen_GraphicsApply');
    submissions.push(values);
    return admission;
}}}}});
// Scaleform's native ExternalInterface callable need not expose Function.apply.
// Admission must still deliver the complete primitive ABI through a direct call.
context.flash.external.ExternalInterface.call.apply = undefined;
for (const file of ['GraphicsReadMethods.as.inc', 'GraphicsDraftMethods.as.inc']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), context, {timeout: 1000});
}
context.InitializeGraphicsDraft(14335);
assert.equal(context.CanApplyGraphicsDraft(), false);
assert.equal(context.SetGraphicsDraftValue(11, 1), false, 'Stereo has no edit authority');
assert.equal(context.SetGraphicsDraftValue(2, 4), false);
assert.equal(context.SetGraphicsDraftValue(3, 1), true);
assert.equal(context.GraphicsBaseline[3], 0);
assert.equal(context.CanApplyGraphicsDraft(), true);
admission = 1;
assert.equal(context.SubmitGraphicsDraft(), false);
assert.equal(context.GraphicsPending, false);
admission = 0;
assert.equal(context.SubmitGraphicsDraft(), true);
assert.throws(() => context.InitializeGraphicsDraft(14335), 'Initialization cannot discard an accepted request');
assert.equal(submissions.at(-1).length, 30);
assert.deepEqual(submissions.at(-1), [14335, ...native.slice(0, 14), ...native.slice(0, 3), 1, ...native.slice(4, 14), 0]);
assert.equal(context.SetGraphicsDraftValue(4, 1), false);
status = 1;
context.ObserveGraphicsDraft();
assert.equal(context.GraphicsPending, true);
native[3] = 1; native[14] = 1; status = 2;
context.ObserveGraphicsDraft();
assert.equal(context.GraphicsBaseline[3], 1);
assert.equal(context.CanApplyGraphicsDraft(), false, 'Verified Apply clears dirty state');
context.SetGraphicsDraftValue(4, 1);
context.SubmitGraphicsDraft();
native[1] = 0; status = 6;
context.ObserveGraphicsDraft();
assert.equal(context.GraphicsBaseline[1], 0, 'Rejection refreshes the real baseline');
assert.equal(context.GraphicsDraft[1], 0, 'Untouched fields follow external changes after rejection');
assert.equal(context.GraphicsDraft[4], 1, 'Rejection retains the user draft');
assert.equal(context.CanApplyGraphicsDraft(), true);
context.SubmitGraphicsDraft(); status = 7;
context.ObserveGraphicsDraft();
assert.equal(context.CanApplyGraphicsDraft(), false);
context.CloseGraphicsDraft(); context.CloseGraphicsDraft();
assert.equal(closes, 1);
assert.equal(context.SetGraphicsDraftValue(3, 0), false);
native[12] = undefined;
context.InitializeGraphicsDraft(14335);
assert.equal(context.SetGraphicsDraftValue(4, 1), true);
assert.equal(context.CanApplyGraphicsDraft(), false, 'Partial reads cannot invent a full Apply baseline');
assert.equal(context.GraphicsBaseline[12], undefined);
assert.throws(() => context.InitializeGraphicsDraft(16383));
native[12] = 1920;
context.InitializeGraphicsDraft(14335);
context.SetGraphicsDraftValue(4, 1);
context.SubmitGraphicsDraft();
status = 2;
context.ObserveGraphicsDraft();
assert.equal(context.GraphicsUnavailable, true, 'Success without matching native readback is not a successful Apply');
assert.equal(context.GraphicsBaseline[4], 0);
assert.equal(context.CanApplyGraphicsDraft(), false);
console.log('GRAPHICS_FRONTEND_DRAFT_PASS');
