# Live subtitle script migration

This directory owns the Batman subtitle worker entry and verified frontend/pause resource generation. `../Stage-CombinedLivePack.ps1` now stages both the standalone subtitle component and the supported three-pack combination. The current combined candidate is `output/batman-migration-final-a/candidate`; it contains no hook DLL or installation approvals. The existing installed startup-only pack is unchanged.

Current native integration evidence: `output/normal-combined-final-a/report.json` passes all six subtitle sizes, saved-state initialization, persistent font writes, actual unchanged scale-blob execution, shared graphics menu ownership and five-video suppression. The freshly built restricted worker and extracted normal DLL are tested together with checked temporary permission cleanup. This does not establish visual texture parity in Batman. See [current migration evidence](../../../../docs/superpowers/plans/2026-09-14-native-menu-catalogs.md). Historical checkpoints later in this document describe the implementation sequence, not remaining work.

`handler.ts` registers exactly one callback and delegates to `SubtitleEvents`. Event 23 accepts one integer menu state 0..5 and proposes `[ConsoleFontSize, scale]`. Event 24 accepts the native initialization pair `[present, savedFontSize]` and proposes `[scale]`. Absent values must be `[0,0]` and select XL (scale 4); present values must be supported font sizes 5..10. Unknown events, malformed presence, invalid arity and unsupported numbers throw instead of repairing input.

Native installed approval must independently bind these events to the persistent font setting and scale slot. This script does not read/write files, choose addresses, authorize hooks, or call Node. Font/scale mappings remain in `../policies/SubtitlePolicy.ts`.

Compile and test from the repository root into a fresh output path:

```powershell
node tools/HelenScriptAuthoringProof/node_modules/typescript/bin/tsc --strict --target ES2022 --lib ES2022 --module none --ignoreDeprecations 6.0 --outFile output/batman-live-subtitle-handler-a/handler.js games/HelenBatmanAA/scripts/live-subtitles/handler.ts
node games/HelenBatmanAA/scripts/live-subtitles/Test-Handler.js output/batman-live-subtitle-handler-a/handler.js
```

The test executes the compiled entry and checks all six saved/menu states, missing saved input, exact event/arity boundaries, no input mutation and reply independence. The neutral real-worker handler imports the same `SubtitleEvents` rather than duplicating Batman initialization/change logic. `output/batman-events-inline-a/report.json` records a passing restricted-worker/two-pack/actual-inline-DLL fixture with cleanup true; compiled neutral source SHA-256 `45D772155067EB10053DEE84A80B77181EBBF24CB17F11981D5D79048683E533`.

The generated frontend and pause assets use the read/submit/status/cancel callbacks instead of legacy control-code/toggle-burst communication. Next integration must bind those callbacks in the approved runtime pack. Do not carry legacy commands, observers or a second subtitle writer into that candidate. Actual game parity remains untested for this new live entry.

## Frontend class verification

`Generate-Frontend.js` accepts only the verified original ListItem source and derives its scale table/default by executing the compiled subtitle entry. It preserves stock row methods and adds subtitle-specific methods from `SubtitleMethods.as.inc`. Rendering never submits changes; only explicit input does. Pending status is read on normal movie frames without blocking or timer-based discovery. Close revokes the menu context once.

Run a fresh, repository-local bytecode round trip:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games/HelenBatmanAA/scripts/live-subtitles/Test-FrontendRoundTrip.ps1 -OutputRoot C:/dev/helenhook/output/batman-live-subtitle-roundtrip-b
```

The runner verifies original GFx fingerprints, compiles TypeScript, runs handler and generated ActionScript behavior tests, imports both pause/MainV2 copies with FFDec, decompiles both, reruns behavior tests, and records artifact hashes. FFDec uses a temporary output-local profile; no machine-wide configuration is changed.

Verified run: `output/batman-live-subtitle-roundtrip-a/report.json`, outcome Pass. These are class-only GFx copies, **not installable packs**: the dedicated subtitle row, subtitle-off disabled styling, parent-screen close/restore behavior and package/profile integration remain required. See `docs/superpowers/plans/2026-09-14-live-subtitle-frontend.md` for the remaining gates.

The runner also supports `-DedicatedRows`, which rebuilds the structure tool, verifies original XML fingerprints, adds the fifth row, and checks compiled geometry plus decompiled row initialization. The source-provenance run is `output/batman-live-subtitle-provenance-a/report.json`. It includes subtitle-off dimming/input refusal and separate persistence dirty tracking.

## Package and resource verification

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games/HelenBatmanAA/scripts/live-subtitles/Stage-SubtitlePackages.ps1 -GfxRoot C:/dev/helenhook/output/batman-live-subtitle-provenance-a -OutputRoot C:/dev/helenhook/output/batman-live-subtitle-deltas-b
```

Use a fresh output path. The stage refuses stale GFx sources/artifacts, verifies retail package identities, rebuilds the patcher, injects both movies, and extracts them again for exact comparison. It generates only the two declared resource deltas plus `files.json`; `Test-SubtitleDeltas.js` independently reconstructs every target byte and checks manifest/header identities. The report inventories resource hashes and sizes. No game files are installed or overwritten.

Verified run: `output/batman-live-subtitle-deltas-a/report.json`, outcome Pass. Both package hashes match the preceding package-only run. The three patcher regression tests also pass, including the physical-table/logical-payload overlap case. These resources still require native recipe/profile integration and combination packaging; they are not a release ZIP or an installed candidate. Stock volume-save interaction and manual game parity remain unverified.

## Pack-only staging

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games/HelenBatmanAA/scripts/live-subtitles/Stage-LiveSubtitlePack.ps1 -OutputRoot C:/dev/helenhook/output/batman-live-pack-b -WorkerBuildRoot C:/dev/helenhook/output/script-source-green-a/build
```

This rebuilds the GFx, packages, deltas, x64 isolated worker and native scale-recipe exporter. It generates the scale and shared menu recipes afresh and stages the reviewed font texture with a pinned content hash. Set HELEN_ASYLUM_STARTUP to the original Startup_INT.upk. The C# tool rebuilds the atlas each time. The output `helengamehook` tree contains exactly 13 files: one subtitle pack, its worker and a profile with a fresh container identity and exact worker hash. It contains no legacy command/observer backend, hook DLL or installation receipt. The unresolved source `profile-template.json` is not itself an approvable profile.

`Test-StagedPack.js` checks the actual file inventory, worker identity, texture, relocation placeholders, declarations and compiled handler. Verified run: `output/batman-live-pack-a/report.json`, exit 0. The worker's full rebuild emitted warnings from the existing third-party QuickJS source; the worker build and recipe exporter completed successfully. The generated profile separately passed the Win32 `HelenLiveScriptProfileTests.exe <profile-path>` native parser; a missing file and the unresolved template both failed as required.

This is **pack-only staging, not runtime admission or gameplay proof**. The next gate is loading this actual declaration/asset set through the generic native pack loader and restricted-worker fixture with isolated test INIs. No profile has been installed, no game launched, and no commit made. A compatible freshly verified hook DLL, safe installation handoff, all-pack composition and gameplay parity remain outstanding.

## Native staged-pack integration

Build the `BatmanLiveSubtitlePackTests` target in the existing Win32 script-evaluation build, then run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games/HelenBatmanAA/scripts/live-subtitles/Test-LivePack.ps1 -CandidateRoot C:/dev/helenhook/output/batman-live-pack-a -HostBuildRoot C:/dev/helenhook/output/native-mailbox-win32-a -OutputRoot C:/dev/helenhook/output/batman-live-admission-b
```

The runner checks the candidate inventory, copies it unchanged apart from a fresh fixture container identity, and temporarily installs that copied worker's LPAC approval. The native harness loads the actual split pack and profile, rejects an unsupported executable size, and uses an explicit fixture Documents root. No real Documents path is resolved and no Batman machine code is relocated or executed.

Verified `output/batman-live-admission-a/report.json`: Pass, cleanup true, exit 0. All six actual menu events persist the expected font sizes and publish the expected scales. Saved initialization exposes scale 2 from font 7 without rewriting the INI; the initialization event cannot be submitted as a normal change. Other keys and the unselected BmGame.ini remain intact. Each completion clears its recovery marker. The temporary profile is removed and the worker's original ACL and hash are verified afterward.

This supersedes the native-admission gap in the preceding staging checkpoint, not the remaining game-hook/DLL, stock-save interaction, combined-pack or manual gameplay gates. No actual Batman installation was changed.

`Test-LivePack.ps1 -IncludeSkipVideos` additionally composes the minimal declarative `../skip-videos/pack` source. `output/batman-live-with-skip-b/report.json` passed with cleanup true. The native active set retains all five normalized hidden movie paths and adds no second script or legacy command owner; all six subtitle changes still pass. Graphics-pack composition remains outstanding.

`Test-LivePack.ps1 -IncludeSkipVideos` additionally composes the minimal declarative `../skip-videos/pack` source. `output/batman-live-with-skip-b/report.json` passed with cleanup true. The native active set retains all five normalized hidden movie paths and adds no second script or legacy command owner; all six subtitle changes still pass. Graphics-pack composition remains outstanding.

## Native staged-pack integration

Build the `BatmanLiveSubtitlePackTests` target in the existing Win32 script-evaluation build, then run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games/HelenBatmanAA/scripts/live-subtitles/Test-LivePack.ps1 -CandidateRoot C:/dev/helenhook/output/batman-live-pack-a -HostBuildRoot C:/dev/helenhook/output/native-mailbox-win32-a -OutputRoot C:/dev/helenhook/output/batman-live-admission-b
```

The runner checks the candidate inventory, copies it unchanged apart from a fresh fixture container identity, and temporarily installs that copied worker's LPAC approval. The native harness loads the actual split pack and profile, rejects an unsupported executable size, and uses an explicit fixture Documents root. No real Documents path is resolved and no Batman machine code is relocated or executed.

Verified `output/batman-live-admission-a/report.json`: Pass, cleanup true, exit 0. All six actual menu events persist the expected font sizes and publish the expected scales. Saved initialization exposes scale 2 from font 7 without rewriting the INI; the initialization event cannot be submitted as a normal change. Other keys and the unselected BmGame.ini remain intact. Each completion clears its recovery marker. The temporary profile is removed and the worker's original ACL and hash are verified afterward.

This supersedes the native-admission gap in the preceding staging checkpoint, not the remaining game-hook/DLL, stock-save interaction, combined-pack or manual gameplay gates. No actual Batman installation was changed.

## Pack-only staging

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games/HelenBatmanAA/scripts/live-subtitles/Stage-LiveSubtitlePack.ps1 -OutputRoot C:/dev/helenhook/output/batman-live-pack-b -WorkerBuildRoot C:/dev/helenhook/output/script-source-green-a/build
```

This rebuilds the GFx, packages, deltas, x64 isolated worker and native scale-recipe exporter. It generates the scale and shared menu recipes afresh and stages the reviewed font texture with a pinned content hash. Set HELEN_ASYLUM_STARTUP to the original Startup_INT.upk. The C# tool rebuilds the atlas each time. The output `helengamehook` tree contains exactly 13 files: one subtitle pack, its worker and a profile with a fresh container identity and exact worker hash. It contains no legacy command/observer backend, hook DLL or installation receipt. The unresolved source `profile-template.json` is not itself an approvable profile.

`Test-StagedPack.js` checks the actual file inventory, worker identity, texture, relocation placeholders, declarations and compiled handler. Verified run: `output/batman-live-pack-a/report.json`, exit 0. The worker's full rebuild emitted warnings from the existing third-party QuickJS source; the worker build and recipe exporter completed successfully. The generated profile separately passed the Win32 `HelenLiveScriptProfileTests.exe <profile-path>` native parser; a missing file and the unresolved template both failed as required.

This is **pack-only staging, not runtime admission or gameplay proof**. The next gate is loading this actual declaration/asset set through the generic native pack loader and restricted-worker fixture with isolated test INIs. No profile has been installed, no game launched, and no commit made. A compatible freshly verified hook DLL, safe installation handoff, all-pack composition and gameplay parity remain outstanding.
