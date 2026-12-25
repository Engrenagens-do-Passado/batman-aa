const fs = require('node:fs');
const path = require('node:path');

/** @brief Converts required integer-domain metadata to the narrow numeric protocol schema, leaving semantic choices to native validation. */
function constraint(field) {
    if (!Number.isSafeInteger(field.minimum) || !Number.isSafeInteger(field.maximum) || field.minimum > field.maximum) {
        throw new Error('Invalid graphics numeric field domain');
    }
    return {minimum: field.minimum, maximum: field.maximum, integerOnly: true};
}

/** @brief Produces an uninstalled own-pack approval candidate from existing graphics metadata and explicit worker identity. */
function buildProfile(workerSha256, containerName) {
    if (!/^[a-fA-F0-9]{64}$/.test(workerSha256) || !/^HelenHook\.Script\.[a-fA-F0-9]{32}$/.test(containerName)) {
        throw new Error('Require an explicit worker SHA-256 and fresh container identity');
    }
    const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config-fields.json'), 'utf8'));
    const codec = JSON.parse(fs.readFileSync(path.join(__dirname, 'state-codec.json'), 'utf8'));
    if (config.fields.length !== 15 || codec.fields.length !== 14 || config.allowedMask !== 30719 || config.route !== 'graphics-session') {
        throw new Error('Graphics event contract requires the approved 14-field policy and auxiliary state');
    }
    const bindings = [];
    for (let field = 0; field < config.fields.length; ++field) {
        bindings.push({name: 'Helen_GraphicsRead_' + field, kind: 'read-owner-state', target: 'graphics.apply', field});
    }
    bindings.push({name: 'Helen_GraphicsApply', kind: 'submit', target: 'graphics.apply'},
        {name: 'Helen_GraphicsStatus', kind: 'status'}, {name: 'Helen_GraphicsClose', kind: 'cancel'});
    bindings.push(
        {name: 'Helen_GraphicsModesCapture', kind: 'capture-owner-catalog', target: 'graphics.apply', field: 0},
        {name: 'Helen_GraphicsModesValue', kind: 'read-owner-catalog', target: 'graphics.apply', field: 0},
        {name: 'Helen_GraphicsWindowCapture', kind: 'capture-owner-catalog', target: 'graphics.apply', field: 1},
        {name: 'Helen_GraphicsWindowValue', kind: 'read-owner-catalog', target: 'graphics.apply', field: 1});
    return {
        schemaVersion: 1, id: 'batman.graphics.live', packId: 'batman-aa-live-graphics', buildId: 'steam-goty-1.0',
        source: 'scripts/handler.js', worker: 'script-runtime/HelenLiveWorker.exe', workerSha256, containerName,
        menu: {interface: 'batman.menu', bindings},
        events: [{id: 31, name: 'graphics.apply',
            inputs: [{minimum: 0, maximum: config.allowedMask & 16383, integerOnly: true},
                ...codec.fields.map(constraint), ...codec.fields.map(constraint), constraint(config.fields[14])],
            outputs: [{minimum: 0, maximum: config.allowedMask, integerOnly: true}, ...config.fields.map(constraint)],
            target: {kind: 'owner-transaction', recipe: 'graphics.apply'}}]
    };
}

/** @brief Writes only a fresh repository output candidate; it neither approves a profile nor changes an installed pack. */
function main(arguments) {
    if (arguments.length !== 3) throw new Error('Supply output file, worker SHA-256 and fresh container name');
    const output = path.resolve(arguments[0]);
    const repository = path.resolve(__dirname, '../../../..');
    const relative = path.relative(path.join(repository, 'output'), output);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || fs.existsSync(output)) {
        throw new Error('Require a fresh profile beneath repository output');
    }
    const profile = buildProfile(arguments[1], arguments[2]);
    fs.mkdirSync(path.dirname(output), {recursive: true});
    fs.writeFileSync(output, JSON.stringify(profile, null, 2) + '\n', {flag: 'wx'});
    console.log(output);
}

module.exports = {buildProfile};
if (require.main === module) main(process.argv.slice(2));
