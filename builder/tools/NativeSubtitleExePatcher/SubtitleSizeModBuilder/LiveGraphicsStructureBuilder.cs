using System.Security.Cryptography;
using System.Text;

namespace SubtitleSizeModBuilder;

/** @brief Emits the stock graphics shell geometry with a supplied pack controller and existing row presentation, without legacy native bindings or INI bootstrap. */
internal static class LiveGraphicsStructureBuilder {
    /** @brief Pinned retail MainV2 XML; modified extracted input must not silently enter a fresh build. */
    private const string FrontendHash = "94BBFED21F610615BF96E2DE673CEE161F00138CE46FFB0AC0E436BC781539B1";

    /** @brief Checks source identity and fresh output before writing structure and selected scripts; never invokes the game or deletes prior outputs. */
    public static void Build(string root, string output, string frameScript, bool includeSubtitles) {
        string frontend = Path.Combine(root, "extracted", "frontend", "mainv2", "frontend-mainv2.xml");
        using (FileStream input = File.OpenRead(frontend)) {
            if (Convert.ToHexString(SHA256.HashData(input)) != FrontendHash) {
                throw new InvalidOperationException("Live graphics frontend source identity mismatch.");
            }
        }
        string frame = File.ReadAllText(frameScript);
        if (!frame.Contains("class rs.ui.LiveGraphicsController") || !frame.Contains("InitializeGraphicsScreen(this,14335,") || frame.Contains("Helen_Graphics_")) {
            throw new InvalidOperationException("Require the generated live graphics screen, not a legacy controller or class-only fixture.");
        }
        if (Directory.Exists(output) || File.Exists(output)) {
            throw new InvalidOperationException("Live graphics structure requires a fresh output directory.");
        }
        Directory.CreateDirectory(output);
        string graphicsXml = Path.Combine(output, includeSubtitles ? "MainV2-graphics.xml" : "MainV2.xml");
        GraphicsOptionsXmlPatcher.PatchShell(frontend, graphicsXml);
        if (includeSubtitles) {
            MainMenuXmlPatcher.Patch(graphicsXml, Path.Combine(output, "MainV2.xml"));
            AccessibilityMenuBuilder.Build(root, output);
            WriteScript(output, "DefineSprite_359_ScreenOptionsAudio/frame_1/DoAction.as", ScriptTemplates.FrontendAudioFrame1);
            WriteScript(output, "DefineSprite_359_ScreenOptionsAudio/frame_1/PlaceObject2_290_List_Template_61/CLIPACTIONRECORD onClipEvent(load).as", ScriptTemplates.PauseAudioSubtitleSizeClipAction);
        }
        WriteScript(output, "ScreenOptionsGraphics.as", GraphicsOptionsShellScriptTemplates.ScreenRegistration);
        WriteScript(output, "ScreenOptionsAudio_2.as", GraphicsOptionsShellScriptTemplates.ScreenRegistration);
        WriteScript(output, "DefineSprite_333_ScreenOptionsMenu/frame_1/DoAction_2.as", GraphicsOptionsShellScriptTemplates.OptionsMenuFrame1);
        WriteScript(output, "DefineSprite_333_ScreenOptionsMenu/frame_1/PlaceObject2_117_GenericButton_37/CLIPACTIONRECORD onClipEvent(load).as", GraphicsOptionsShellScriptTemplates.OptionsMenuGraphicsButtonClipAction);
        WriteScript(output, "DefineSprite_600_ScreenOptionsGraphics/frame_1/DoAction.as", frame);
        WriteScript(output, "DefineSprite_600_ScreenOptionsGraphics/frame_15/DoAction.as", GraphicsOptionsShellScriptTemplates.ScreenFrame15);
        string[] rows = GraphicsOptionsShellScriptTemplates.CreateLiveRowClipActions();
        if (rows.Length != 15) {
            throw new InvalidOperationException("Live graphics layout requires exactly fifteen row actions.");
        }
        for (int index = 0; index < rows.Length; index++) {
            int depth = 141 - index * 8;
            WriteScript(output, $"DefineSprite_600_ScreenOptionsGraphics/frame_1/PlaceObject2_290_List_Template_{depth}/CLIPACTIONRECORD onClipEvent(load).as", rows[index]);
        }
    }

    /** @brief Writes fixed builder-owned relative paths beneath the fresh structure output using BOM-free UTF-8. */
    private static void WriteScript(string output, string relative, string source) {
        string destination = Path.Combine(output, "MainV2-scripts", relative);
        string parent = Path.GetDirectoryName(destination) ?? throw new InvalidOperationException("Script output has no parent directory.");
        Directory.CreateDirectory(parent);
        File.WriteAllText(destination, source, new UTF8Encoding(false));
    }
}
