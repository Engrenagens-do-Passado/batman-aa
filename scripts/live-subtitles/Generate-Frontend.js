const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

/** @brief Derives frontend presentation data from the exact compiled worker entry rather than duplicating its font/scale policy. */
function readPolicy(bundle) {
    let handler;
    const context = vm.createContext({helen: {onEvent(callback) {
        if (handler !== undefined) throw new Error('Multiple script registrations');
        handler = callback;
    }}});
    vm.runInContext(fs.readFileSync(bundle, 'utf8'), context, {timeout: 1000});
    if (typeof handler !== 'function') throw new Error('Missing subtitle event handler');
    const scales = [];
    for (let state = 0; state < 6; state++) {
        const reply = handler(23, [state]);
        if (reply.length !== 2 || !Number.isFinite(reply[1]) || scales.includes(reply[1])) throw new Error('Invalid subtitle presentation policy');
        scales.push(reply[1]);
    }
    const initial = handler(24, [0, 0]);
    const defaultState = initial.length === 1 ? scales.indexOf(initial[0]) : -1;
    if (defaultState < 0) throw new Error('Default policy has no supported menu state');
    return {scales, defaultState};
}

const originalPath = path.resolve(process.argv[2]);
const bundlePath = path.resolve(process.argv[3]);
const output = path.resolve(process.argv[4]);
const repo = path.resolve(__dirname, '../../../..');
const relative = path.relative(path.join(repo, 'output'), output);
if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || fs.existsSync(output)) {
    throw new Error('Require a fresh generated file beneath repository output');
}
const originalBytes = fs.readFileSync(originalPath);
if (crypto.createHash('sha256').update(originalBytes).digest('hex') !== 'f8856392ce2bb0cc3bebb8969b7f6ce45366aad78359522c9dd85100597493f8') {
    throw new Error('Frontend generator requires the verified original ListItem class');
}
const policy = readPolicy(bundlePath);
let source = originalBytes.toString('utf8');
for (const name of ['Init', 'UpdateLRMarkersReal', 'Increment', 'Decrement', 'Cycle', 'SetDefault', 'RestoreInitialValue', 'Destroy', 'HasChanged']) {
    const pattern = new RegExp('function ' + name + '\\(', 'g');
    if ([...source.matchAll(pattern)].length !== 1) throw new Error('Missing unique stock method: ' + name);
    source = source.replace(pattern, 'function Stock_' + name + '(');
}
const fragment = fs.readFileSync(path.join(__dirname, 'SubtitleMethods.as.inc'), 'utf8')
    .replace('@@SCALES@@', JSON.stringify(policy.scales)).replace('@@DEFAULT@@', String(policy.defaultState));
if (fragment.includes('@@')) throw new Error('Unresolved frontend template marker');
const closing = source.lastIndexOf('}');
if (closing < 0 || source.slice(closing + 1).trim() !== '') throw new Error('Unexpected original class boundary');
source = source.slice(0, closing) + fragment + '\n}\n';
fs.mkdirSync(path.dirname(output), {recursive: true});
fs.writeFileSync(output, source, {flag: 'wx'});
console.log(output);
