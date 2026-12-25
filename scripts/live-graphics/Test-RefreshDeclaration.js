"use strict";
/** @brief Built-in assertions keep this fixed-artifact verification independent of native recipe parsing. */
const assert = require("node:assert/strict");
/** @brief Filesystem access is confined to the explicitly supplied repository declaration. */
const fs = require("node:fs");
assert.equal(process.argv.length, 3, "Supply the same-size refresh declaration");
/** @brief Candidate data is not executed, installed or treated as native hook authority by this test. */
const declaration = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
assert.deepEqual(Object.keys(declaration).sort(), ["deviceOffset", "frameOffsets", "rebuildRva", "returnRvas", "site", "skipRva"].sort());
assert.deepEqual(declaration.site, { rva: 11167142, expectedBytes: "85c00f84da0d0000" });
assert.equal(declaration.skipRva, 11170696);
assert.equal(declaration.rebuildRva, 11167150);
assert.equal(declaration.deviceOffset, 16);
assert.deepEqual(declaration.returnRvas, [11182319, 9157245, 11236194, 11245051]);
assert.deepEqual(declaration.frameOffsets, [4, 12, 76, 132, 204]);
/** @brief Original TEST/JE bytes independently determine both destinations; the final frame slot belongs to the native wrapper. */
const code = Buffer.from(declaration.site.expectedBytes, "hex");
assert.equal(declaration.rebuildRva, declaration.site.rva + code.length);
assert.equal(declaration.skipRva, declaration.site.rva + code.length + code.readInt32LE(4));
assert.equal(declaration.frameOffsets.length, declaration.returnRvas.length + 1);
process.stdout.write("SAME_SIZE_REFRESH_DECLARATION_PASS\n");
