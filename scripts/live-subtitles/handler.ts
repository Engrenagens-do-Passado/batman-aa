/// <reference path="../../../../tools/HelenScriptRuntime/helen-live.d.ts" />
/// <reference path="SubtitleEvents.ts" />

/** @brief Registers only subtitle initialization and change policy in the isolated worker; installed profiles select the permitted targets. */
helen.onEvent(BatmanSubtitles.SubtitleEvents.Handle);
