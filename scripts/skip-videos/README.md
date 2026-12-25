# Declarative skip-videos pack

`pack/` is the minimal authoring source for the migrated skip-videos pack. It contains only `pack.json` and the fingerprinted build declaration. It declares all five startup movies missing; it carries no JavaScript, worker, commands, observers, texture replacement, INI write or game-specific native blob. The movie files are not deleted. Scripts remain optional for file-only mods.

The subtitle integration runner's `-IncludeSkipVideos` option copies these two files into a fresh fixture beside the staged live subtitle pack. The actual native pack repository and active-set builder must preserve exactly five normalized hidden paths, exactly one live worker request, and the subtitle pack's existing hooks/slot. The same restricted worker then exercises all six persistent subtitle states.

Verified: `output/batman-live-with-skip-b/report.json`, Pass, cleanup true, exit 0. The initial combined test failed because its expected paths retained manifest capitalization while the native loader deliberately normalizes them; correcting the test to the documented lowercase contract required no loader change. The temporary LPAC profile was removed and worker ACL/hash restored.

This proves native declaration composition, not video skipping in a running Batman process. Full runtime/DLL packaging and gameplay verification remain part of the migration. Nothing has been installed into Steam.
