const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/** @brief Run the actual presentation methods against a sparse set of staged comparisons. */
function verify(file) {
    const source = fs.readFileSync(file, 'utf8');
    const methods = vm.createContext({});
    for (const match of source.matchAll(/(?:function\s+|\.)(InitializeComparisons|UpdateComparison)(?:\s*=\s*function)?\s*\(\s*\)\s*\{/g)) {
        const begin = source.indexOf('{', match.index);
        let depth = 1;
        let end = begin + 1;
        for (; depth && end < source.length; ++end) {
            if (source[end] === '{') ++depth;
            else if (source[end] === '}') --depth;
        }
        assert.equal(depth, 0);
        methods[match[1]] = vm.runInContext('(function()' + source.slice(begin, end) + ')', methods);
    }
    const screen = {FocusIndex: 5, Comparison6: {}, Comparison7: {}, Comparison12: {}};
    methods.Screen = screen;
    methods.GraphicsDraft = Object.freeze([1, 0, 1]);
    methods.InitializeComparisons();
    assert.equal(screen.Comparison6._visible, true);
    for (const index of [6, 11, 5, 14, 5, 0, -1, 5.5, undefined, 11]) {
        screen.FocusIndex = index;
        methods.UpdateComparison();
        methods.UpdateComparison();
        for (const row of [6, 7, 12]) {
            assert.equal(screen['Comparison' + row]._visible, index === row - 1);
        }
    }
    assert.deepEqual(methods.GraphicsDraft, [1, 0, 1]);
}
verify(path.join(__dirname, 'GraphicsScreenMethods.as.inc'));
if (process.argv[2]) verify(process.argv[2]);
console.log('GRAPHICS_COMPARISON_FOCUS_PASS');
