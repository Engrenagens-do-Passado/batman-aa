using System.Security.Cryptography;
using System.Text;

namespace SubtitleSizeModBuilder;

/** @brief Reuses verified row geometry without building legacy subtitle writer assets; all outputs belong to a fresh candidate directory. */
internal static class LiveSubtitleStructureBuilder {
    /** @brief Exact original pause XML corresponding to the independently verified retail GFx input. */
    private const string PauseHash = "1166B4153D67968A48285174359FCAFF9967B3842FE16F43A4477788516D53D9";
    /** @brief Exact original MainV2 XML; modified or stale builder inputs must be rejected. */
    private const string FrontendHash = "94BBFED21F610615BF96E2DE673CEE161F00138CE46FFB0AC0E436BC781539B1";

    /** @brief Verifies source identity and emits structure only; never overwrites an existing output or invokes the game. */
    public static void Build(string root, string output) {
        string pause = Path.Combine(root, "extracted", "pause", "Pause.xml");
        string frontend = Path.Combine(root, "extracted", "frontend", "mainv2", "frontend-mainv2.xml");
        RequireHash(pause, PauseHash);
        RequireHash(frontend, FrontendHash);
        if (Directory.Exists(output) || File.Exists(output)) {
            throw new InvalidOperationException("Live subtitle structure requires a fresh output directory.");
        }
        Directory.CreateDirectory(output);
        PauseXmlPatcher.Patch(pause, Path.Combine(output, "Pause.xml"));
        MainMenuXmlPatcher.Patch(frontend, Path.Combine(output, "MainV2.xml"));
        WriteScript(output, "Pause-scripts/DefineSprite_394_ScreenOptionsAudio/frame_1/DoAction.as", ScriptTemplates.PauseAudioFrame1);
        WriteScript(output, "Pause-scripts/DefineSprite_394_ScreenOptionsAudio/frame_12/DoAction.as", ScriptTemplates.PauseAudioFrame12);
        WriteScript(output, "Pause-scripts/DefineSprite_394_ScreenOptionsAudio/frame_1/PlaceObject2_322_List_Template_61/CLIPACTIONRECORD onClipEvent(load).as", ScriptTemplates.PauseAudioSubtitleSizeClipAction);
        WriteScript(output, "MainV2-scripts/DefineSprite_359_ScreenOptionsAudio/frame_1/DoAction.as", ScriptTemplates.FrontendAudioFrame1);
        WriteScript(output, "MainV2-scripts/DefineSprite_359_ScreenOptionsAudio/frame_1/PlaceObject2_290_List_Template_61/CLIPACTIONRECORD onClipEvent(load).as", ScriptTemplates.PauseAudioSubtitleSizeClipAction);
    }

    /** @brief Checks the entire input before any output is created; fails on missing or different source bytes. */
    private static void RequireHash(string path, string expected) {
        using FileStream input = File.OpenRead(path);
        if (Convert.ToHexString(SHA256.HashData(input)) != expected) {
            throw new InvalidOperationException($"Live subtitle structure source identity mismatch: {path}");
        }
    }

    /** @brief Writes a known relative initialization script only beneath the newly created output. */
    private static void WriteScript(string output, string relative, string source) {
        string destination = Path.Combine(output, relative);
        string parent = Path.GetDirectoryName(destination) ?? throw new InvalidOperationException("Script output has no parent directory.");
        Directory.CreateDirectory(parent);
        File.WriteAllText(destination, source, new UTF8Encoding(false));
    }
}
