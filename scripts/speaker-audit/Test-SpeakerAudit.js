"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");

/** @brief Track action coverage separately because a Kismet target can change between lines. */
function CheckActions(packages, attributed) {
    const remaining = new Set();
    const radio = new Set();
    let actionCount = 0;
    let fmodCount = 0;
    const sharedLabels = new Set();
    const sharedActions = [];
    for (const pkg of packages) {
        const waves = new Map(pkg.waves.map(wave => [wave.id, wave]));
        for (const action of pkg.actions) {
            ++actionCount;
            assert(!Object.hasOwn(action, "character"));
            if (action.fmodSound) {
                ++fmodCount;
                assert.equal(action.bSubtitles, false);
                assert.equal(action.waveIds, undefined);
            } else if (action.cue) {
                assert(action.waveIds.length > 0);
                for (const id of action.waveIds) {
                    const wave = waves.get(id);
                    assert(wave, "Missing action wave in " + pkg.localized);
                    if (wave.subtitleCount > 0 && !attributed.has(wave.path)) {
                        remaining.add(wave.path);
                        if (action.kind === "RSeqAct_RadioDialogueLine") {
                            radio.add(wave.path);
                        }
                    }
                }
            }
            if (pkg.source === "Maps/Max/Max_C8.umap") {
                for (const link of action.links) {
                    if (link.variables.some(variable => variable.id === 428)) {
                        if (action.conversation) {
                            sharedLabels.add(link.label);
                        } else if (action.kind === "RBMSeqAct_PlaySpeech") {
                            sharedActions.push(action.id);
                        }
                    }
                }
            }
        }
    }
    assert.equal(actionCount, 1377);
    assert.equal(fmodCount, 1);
    assert.equal(remaining.size, 1129);
    assert.equal(radio.size, 131);
    assert.deepEqual(sharedLabels, new Set(["Jack_Ryder", "Joker"]));
    assert.deepEqual(sharedActions, [370, 371]);
}

/** @brief Check the inspected GOTY English corpus, including random choices, repeated assets and the elevator exchange. */
function CheckCatalog(packages) {
    const speakers = new Set();
    const pathsWithText = new Set();
    const speakersByPath = new Map();
    const namedPathsWithText = new Set();
    const voicesByPath = new Map();
    const voicedPathsWithText = new Set();
    const banks = new Set();
    let barkCount = 0;
    const seenPackages = new Set();
    const elevator = [];
    let waveCount = 0;
    let withText = 0;
    let lineCount = 0;
    let randomCount = 0;
    let all = 0;
    let some = 0;
    let none = 0;

    for (const pkg of packages) {
        assert(!seenPackages.has(pkg.localized));
        seenPackages.add(pkg.localized);
        const waves = new Map();
        for (const wave of pkg.waves) {
            assert(!waves.has(wave.id));
            waves.set(wave.id, wave);
            ++waveCount;
            if (wave.subtitleCount > 0) {
                ++withText;
                pathsWithText.add(wave.path);
            }
        }
        for (const bark of pkg.barks) {
            ++barkCount;
            banks.add(pkg.source + "#" + bark.bank);
            assert(bark.voiceType && bark.voiceType !== "None");
            assert(bark.waveIds.length > 0);
            for (const id of bark.waveIds) {
                const wave = waves.get(id);
                assert(wave, "Missing voice bank wave in " + pkg.localized);
                assert(!voicesByPath.has(wave.path), "Unexpected duplicate bark path " + wave.path);
                voicesByPath.set(wave.path, bark.voiceType);
                if (wave.subtitleCount > 0) {
                    voicedPathsWithText.add(wave.path);
                }
            }
        }
        for (const line of pkg.lines) {
            ++lineCount;
            speakers.add(line.character);
            assert(line.waveIds.length > 0);
            if (line.firstNode > 0) {
                ++randomCount;
            } else {
                assert.equal(line.waveIds.length, 1);
            }
            let captioned = 0;
            for (const id of line.waveIds) {
                const wave = waves.get(id);
                assert(wave, "Missing localized wave in " + pkg.localized);
                if (speakersByPath.has(wave.path)) {
                    assert.equal(speakersByPath.get(wave.path), line.character, wave.path);
                }
                speakersByPath.set(wave.path, line.character);
                if (wave.subtitleCount > 0) {
                    ++captioned;
                    namedPathsWithText.add(wave.path);
                }
            }
            if (captioned === 0) {
                ++none;
            } else if (captioned === line.waveIds.length) {
                ++all;
            } else {
                ++some;
            }
            if (pkg.source === "Maps/Max/Max_IntroParty.umap" && line.conversation === 1604) {
                assert.equal(line.line, elevator.length + 1);
                assert.deepEqual(line.waveIds, [14 + elevator.length]);
                assert.equal(captioned, 1);
                elevator.push(line.character);
            }
        }
    }

    assert.deepEqual(elevator, ["Joker", "Batman", "Joker", "Frank_Boles", "Joker", "Batman", "Joker", "Joker"]);
    assert.equal(packages.length, 321);
    assert.equal(waveCount, 4184);
    assert.equal(withText, 3862);
    assert.equal(pathsWithText.size, 3308);
    assert.equal(lineCount, 1097);
    assert.equal(randomCount, 22);
    assert.equal(speakers.size, 42);
    assert.equal(speakersByPath.size, 1081);
    assert.equal(namedPathsWithText.size, 1033);
    assert.equal(banks.size, 11);
    assert.equal(barkCount, 368);
    assert.equal(voicesByPath.size, 869);
    assert.equal(voicedPathsWithText.size, 834);
    const voiceCounts = new Map();
    for (const path of voicedPathsWithText) {
        const voice = voicesByPath.get(path);
        voiceCounts.set(voice, (voiceCounts.get(voice) ?? 0) + 1);
    }
    assert.deepEqual(Object.fromEntries(voiceCounts), {
        Bane: 5, Masked_Guard1: 22, Masked_Guard2: 23, Henchman_1: 324, Henchman_2: 330,
        Joker: 113, VENOM_HENCHMAN1: 4, Venom_Joker: 1, Zsasz: 12
    });
    const attributed = new Set([...voicedPathsWithText, ...namedPathsWithText]);
    assert.equal(attributed.size, 1867);
    CheckActions(packages, attributed);
    assert.deepEqual({ all, some, none }, { all: 1046, some: 1, none: 50 });
    console.log("Asylum GOTY INT passed: elevator, voice banks, action coverage and shared targets.");
}

CheckCatalog(JSON.parse(fs.readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, "")));
