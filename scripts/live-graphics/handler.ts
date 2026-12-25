/// <reference path="../../../../tools/HelenScriptRuntime/helen-live.d.ts" />
/// <reference path="GraphicsEvents.ts" />

/** @brief Registers graphics proposal policy only; native approval and game-thread execution remain separate requirements. */
helen.onEvent(BatmanGraphics.GraphicsEvents.Handle);
