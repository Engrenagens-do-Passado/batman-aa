# Batman pack policies

Pure TypeScript policy code for the full pack migration. No Node, filesystem, memory or engine API is exposed here. Node is used only to test the compiled JavaScript during development.

Run from the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File games/HelenBatmanAA/scripts/policies/Test-Policies.ps1
```

Every run compiles fresh outputs under `output/batman-policy-<id>` and tests that exact bundle. The compiler uses the existing ES2022/legacy module-detection mode; bundling concatenates only explicitly listed generated files, without deprecated TypeScript `outFile`/`module:none` options.

- `SubtitlePolicy`: all six native scales and persistent `ConsoleFontSize` mappings.
- `GraphicsPolicy`: fourteen direct-ABI field encodings, presets, derived detail level/mode and immutable changed-field plans. Stereo remains unsupported even if a caller supplies its capability bit.
- `GraphicsEdit`: intentions for a separately authorized native operation, not a filesystem or memory capability.

Parity references: `HelenRuntime/BatmanGraphicsDraftState.cpp`, `HelenRuntime/BatmanGraphicsConfigService.cpp`, and `games/HelenBatmanAA/experiments/session-live/SessionGraphicsDelta.cpp`. The direct ABI deliberately excludes obsolete legacy MSAA states 4 and 6.

Status: these policies are compiled into the migrated live handlers and exercised through restricted workers, generic native services and the normal DLL in repository-owned fixtures. The legacy Batman backend is no longer linked into the production DLL. The installed game remains unchanged; manual visual parity for this migration has not been established. Use `../Stage-CombinedLivePack.ps1` to stage supported packs, not this source directory. See [acceptance evidence](../../../../docs/batman-migration-acceptance.md).
