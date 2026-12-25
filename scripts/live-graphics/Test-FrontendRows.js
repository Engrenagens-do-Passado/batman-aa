const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Catches row/field mismatches, reversed arrows, invented availability and premature Apply success.
const adapter = path.join(__dirname, 'GraphicsRowMethods.as.inc');
assert.ok(fs.existsSync(adapter), 'The live controller must implement the existing scalar row interface');
let native = [0,1,2,0,0,0,0,0,0,0,1,0,1920,1080,0];
let status = 0;
const requests = [];
const controller = vm.createContext({flash: {external: {ExternalInterface: {call(name, ...values) {
    if (name.startsWith('Helen_GraphicsRead_')) return native[Number(name.slice(19))];
    if (name === 'Helen_GraphicsModesCapture' || name === 'Helen_GraphicsWindowCapture') return undefined;
    if (name === 'Helen_GraphicsStatus') return status;
    assert.equal(name, 'Helen_GraphicsApply');
    requests.push(values);
    return 0;
}}}}});
vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),controller);
for (const file of ['GraphicsReadMethods.as.inc', 'GraphicsDraftMethods.as.inc', 'GraphicsRowMethods.as.inc', 'GraphicsScreenMethods.as.inc','GraphicsCatalogMethods.as.inc','GraphicsResolutionMethods.as.inc']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), controller);
}
const screen = {ReUpdate() {}};
for (let index = 1; index <= 15; index++) screen['GraphicsRow' + index] = {Update() {}};
controller.InitializeGraphicsScreen(screen,14335,controller.BatmanPolicy.ResolutionPolicy);
for (const [row, field, value] of [[1,0,0],[3,1,1],[4,2,2],[6,3,0],[7,4,0],[8,5,0],[9,6,0],[10,7,0],[11,8,0],[12,9,0],[13,10,1],[14,11,0]]) {
    assert.equal(controller.GetGraphicsFieldForRow(row), field);
    assert.equal(controller.GetDraftIndex(row), value);
}
const templates = fs.readFileSync(path.join(__dirname, '../../builder/tools/NativeSubtitleExePatcher/SubtitleSizeModBuilder/GraphicsOptionsShellScriptTemplates.cs'), 'utf8');

/** @brief Executes the existing production row's emitted AS body, substituting only its builder parameters. */
function createRow(method, rowIndex, label, names) {
    const start = templates.indexOf('private static string ' + method + '(');
    assert.ok(start >= 0);
    const bodyStart = templates.indexOf('onClipEvent(load){', start) + 'onClipEvent(load){'.length;
    const bodyEnd = templates.indexOf('""";', bodyStart);
    let body = templates.slice(bodyStart, bodyEnd).trim();
    assert.equal(body.at(-1), '}');
    body = body.slice(0, -1).replaceAll('{{escapedLabel}}', label)
        .replaceAll('{{rowIndex}}', String(rowIndex))
        .replaceAll('{{escapedValues}}', names.map(name => JSON.stringify(name)).join(','));
    const alignmentStart = templates.indexOf('return """', templates.indexOf('private static string CreateEditableRowArrowAlignmentAction')) + 'return """'.length;
    body = body.replace('{{CreateEditableRowArrowAlignmentAction()}}', templates.slice(alignmentStart, templates.indexOf('""";', alignmentStart)));
    if (process.argv[3]) {
        const recovered = fs.readFileSync(path.join(process.argv[3],`DefineSprite_600_ScreenOptionsGraphics/frame_1/PlaceObject2_290_List_Template_${149-rowIndex*8}/CLIPACTIONRECORD onClipEvent(load).as`),'utf8').trim();
        assert.ok(recovered.startsWith('onClipEvent(load){') && recovered.endsWith('}'));
        body = recovered.slice('onClipEvent(load){'.length,-1);
    }
    const row = vm.createContext({_parent: {GraphicsOptionsController: controller}, Label: {text: ''}, ItemText: {text: ''}, LeftClicker: {_x: -50}, RightClicker: {_x: 50}});
    vm.runInContext(body, row);
    screen['GraphicsRow' + rowIndex] = row;
    return row;
}

const msaa = createRow('CreateActiveRowClipAction', 4, 'MSAA', ['Off','2x','4x','8x','16x']);
assert.equal(msaa.ItemText.text, '4x');
assert.equal(msaa.LeftClicker._x, -62);
assert.equal(msaa.RightClicker._x, 62);
msaa._xmouse = -20; msaa.RunAction(true);
assert.equal(msaa.ItemText.text, '2x');
msaa._xmouse = 20; msaa.RunAction(true); msaa.Update();
assert.equal(msaa.ItemText.text, '4x');
msaa.Increment(); msaa.Increment(); msaa.Update();
assert.equal(msaa.ItemText.text, '16x');
assert.equal(controller.GraphicsDraft[2], 5, 'MSAA must skip the invalid normalized state 4');
assert.equal(msaa.RightClicker._visible, false);
const apply = createRow('CreateApplyRowClipAction', 15, '', []);
assert.equal(apply.ItemText._visible, false);
assert.equal(apply.Label._alpha, 100);
apply.RunAction();
assert.equal(requests.length, 1);
assert.equal(apply.Label._alpha, 40);
assert.equal(msaa.LeftClicker._visible, false);
native[2] = 5; status = 2; controller.ObserveGraphicsDraft(); apply.Update();
assert.equal(apply.Label._alpha, 40, 'Verified success leaves Apply disabled');
assert.equal(controller.GetInitialIndex(4), 4);
native[12] = undefined; controller.InitializeGraphicsDraft(14335);
const bloom = createRow('CreateActiveRowClipAction', 6, 'Bloom', ['Off','On']);
assert.equal(bloom.ItemText.text, 'Off', 'Missing resolution must not hide a readable scalar row');
bloom.RunAction(false); bloom.Update();
assert.equal(bloom.ItemText.text, 'On');
assert.equal(controller.CanApply(), false);
const stereo = createRow('CreateActiveRowClipAction', 14, 'Stereo 3D', ['Off','On']);
stereo.RunAction(false);
assert.equal(controller.GraphicsDraft[11], 0);
assert.equal(stereo.RightClicker._visible, false);
assert.equal(controller.GetDraftIndex(2), -1, 'Resolution is not a scalar row');
assert.equal(controller.GetDraftIndex('4'), -1, 'Row identity must be numeric');
native[3] = undefined; controller.InitializeGraphicsDraft(14335); bloom.Update();
assert.equal(bloom.ItemText.text, 'Unavailable');
assert.equal(bloom.LeftClicker._visible, false);
assert.equal(bloom.RightClicker._visible, false);
native[3] = 0; native[12] = 1920; controller.InitializeGraphicsDraft(14335);
const physx = createRow('CreateActiveRowClipAction', 13, 'PhysX', ['Off','Normal','High']);
physx.Increment(); physx.Update();
assert.equal(physx.ItemText.text, 'High');
physx.RunAction(false); physx.Update();
assert.equal(physx.ItemText.text, 'Off', 'Activation wraps while directional arrows clamp');
physx.Decrement(); physx.Update();
assert.equal(physx.ItemText.text, 'Off');
assert.equal(controller.GraphicsDraft[10], 0);
assert.equal(controller.GraphicsBaseline[10], 1);
controller.GraphicsLocked = true; physx.Update(); apply.Update();
assert.equal(physx.RightClicker._visible, false);
assert.equal(apply.Label._alpha, 40);
controller.InitializeGraphicsDraft(14335);
assert.equal(typeof controller.SetDetailPreset, 'function', 'Detail presets must edit the live draft');
const detail = createRow('CreateDetailLevelRowClipAction', 5, '', []);
assert.equal(detail.ItemText.text, 'Low');
detail.Increment();
assert.equal(detail.ItemText.text, 'Medium');
assert.deepEqual(Array.from(controller.GraphicsDraft.slice(3,10)), [1,1,0,0,0,0,0]);
detail.Increment(); detail.Update();
assert.equal(detail.ItemText.text, 'High');
assert.deepEqual(Array.from(controller.GraphicsDraft.slice(3,10)), [1,1,1,1,1,1,0]);
detail.Increment(); detail.Update();
assert.equal(detail.ItemText.text, 'Very High');
assert.deepEqual(Array.from(controller.GraphicsDraft.slice(3,10)), [1,1,1,1,1,1,1]);
assert.deepEqual(Array.from(controller.GraphicsBaseline.slice(3,10)), [0,0,0,0,0,0,0]);
assert.equal(controller.GraphicsDraft[10], 1, 'Presets do not change PhysX');
assert.equal(controller.GraphicsDraft[2], 5, 'Presets do not change MSAA');
detail.Increment(); detail.Update();
assert.equal(detail.ItemText.text, 'Very High');
detail._xmouse = -20; detail.RunAction(true); detail.Update();
assert.equal(detail.ItemText.text, 'High');
controller.SetGraphicsDraftValue(3,0); detail.Update();
assert.equal(detail.ItemText.text, 'Custom');
detail.Decrement(); detail.Update();
assert.equal(detail.ItemText.text, 'Very High');
detail.RunAction(false); detail.Update();
assert.equal(detail.ItemText.text, 'Low');
assert.equal(controller.SetDetailPreset(4), false);
assert.equal(controller.SetDetailPreset('1'), false);
native[9] = undefined; controller.InitializeGraphicsDraft(14335); detail.Update();
assert.equal(detail.ItemText.text, 'Unavailable');
assert.equal(detail.RightClicker._visible, false);
const before = Array.from(controller.GraphicsDraft);
assert.equal(controller.SetDetailPreset(3), false);
assert.deepEqual(Array.from(controller.GraphicsDraft), before, 'Missing leaf rejects the whole preset without partial edits');
native[9] = 0; controller.InitializeGraphicsDraft(14335 & ~(1 << 8));
assert.equal(controller.SetDetailPreset(3), false, 'Every leaf needs edit authority');
console.log('GRAPHICS_FRONTEND_ROWS_PASS');
