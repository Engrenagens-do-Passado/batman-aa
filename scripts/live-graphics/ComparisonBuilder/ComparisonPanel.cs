using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Security.Cryptography;
using System.Text.Json;

namespace HelenHook.Graphics;

/// @brief Render a fixed English comparison card at twice the stage resolution using the same crop on both originals.
internal static class ComparisonPanel {
    /// @brief Only controls with an independently observable visual effect can receive a screenshot pair.
    private static readonly Dictionary<string, int> Rows = new(StringComparer.Ordinal) {
        ["MaxMultisamples"] = 4, ["Bloom"] = 6, ["DynamicShadows"] = 7, ["MotionBlur"] = 8,
        ["Distortion"] = 9, ["FogVolumes"] = 10, ["DisableSphericalHarmonicLights"] = 11, ["AmbientOcclusion"] = 12
    };

    /// @brief Explain the observable effect in the English menu even when a still comparison is unsuitable.
    private static readonly string[] Explanations = [
        "Choose between a window and full screen.",
        "Changes the number of pixels drawn.\nLook for fine detail and text clarity.",
        "Syncs frames to the display refresh.\nWatch for tearing as the camera moves.\nApplies without restarting the game.",
        "Smooths jagged edges on 3D geometry.\nLook at thin rails and diagonal lines.",
        "Changes several effects together.\nSelect an individual effect to compare it.",
        "Adds a soft glow around bright lights.",
        "Moving objects cast shadows on surfaces.",
        "Softens detail during fast movement.\nCompare while turning the camera.",
        "Bends the scene behind certain effects.\nWatch the air near a source of heat.",
        "Adds haze to areas of the scene.\nLook for changes in distant detail.",
        "Changes how light reaches characters\nand moving objects.",
        "Darkens corners and contact areas.",
        "Changes physics effects.\nLook for moving debris and cloth.",
        "Requires a compatible 3D display.\nA flat image cannot show stereo depth."
    ];

    /// @brief Every non-action row has an explanation. Text-only cards make no claim of screenshot support.
    public static Bitmap Explanation(int row) {
        Bitmap card = new(880, 248, PixelFormat.Format32bppArgb);
        try {
            using System.Drawing.Graphics g = System.Drawing.Graphics.FromImage(card);
            g.Clear(Color.FromArgb(13, 17, 23));
            g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
            using Font tag = new("Arial", 32, FontStyle.Bold, GraphicsUnit.Pixel);
            using Font body = new("Arial", 35, FontStyle.Regular, GraphicsUnit.Pixel);
            using SolidBrush accent = new(Color.FromArgb(255, 188, 24));
            g.FillRectangle(accent, 0, 0, 880, 6);
            g.DrawString("WHAT CHANGES", tag, accent, 24, 22);
            string text = Explanations[row - 1];
            if (g.MeasureString(text, body).Width > 828) { throw new InvalidDataException("Explanation exceeds panel"); }
            g.DrawString(text, body, Brushes.White, 24, 78);
            return card;
        } catch {
            card.Dispose();
            throw;
        }
    }

    /// @brief Map the engine setting to its one-based GFx list position, never the action or display rows.
    public static int Row(string setting) => Rows.TryGetValue(setting, out int row)
        ? row : throw new InvalidDataException("Unknown or nonvisual setting " + setting);

    /// @brief Require pinned original JPEGs from the local benchmark. Paths cannot escape the review directory.
    private static Bitmap Load(string root, JsonElement asset) {
        string name = asset.GetProperty("file").GetString()!;
        if (name != Path.GetFileName(name) || !name.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase)) {
            throw new InvalidDataException("Expected a local JPEG name");
        }
        byte[] data = File.ReadAllBytes(Path.Combine(root, name));
        if (!Convert.ToHexString(SHA256.HashData(data)).Equals(asset.GetProperty("sha256").GetString(),
            StringComparison.OrdinalIgnoreCase)) { throw new InvalidDataException("Screenshot changed " + name); }
        using MemoryStream stream = new(data);
        using Bitmap decoded = new(stream);
        if (decoded.Width != 1280 || decoded.Height != 720 || decoded.RawFormat.Guid != ImageFormat.Jpeg.Guid) {
            throw new InvalidDataException("Expected 1280 by 720 JPEG capture");
        }
        return new Bitmap(decoded);
    }

    /// @brief Validate the off/on polarity, including inverted UE flags and native sample counts.
    public static Bitmap Render(string root, JsonElement pair) {
        string key = pair.GetProperty("setting").GetString()!;
        string off = key switch { "DisableSphericalHarmonicLights" => "True", "MaxMultisamples" => "1", _ => "False" };
        string on = key switch { "DisableSphericalHarmonicLights" => "False", "MaxMultisamples" => "4", _ => "True" };
        JsonElement before = pair.GetProperty("off");
        JsonElement after = pair.GetProperty("on");
        if (before.GetProperty("value").GetString() != off || after.GetProperty("value").GetString() != on ||
            string.Equals(before.GetProperty("sha256").GetString(), after.GetProperty("sha256").GetString(),
                          StringComparison.OrdinalIgnoreCase)) {
            throw new InvalidDataException("Invalid or identical off/on pair");
        }
        using Bitmap first = Load(root, before);
        using Bitmap second = Load(root, after);
        JsonElement area = pair.GetProperty("crop");
        int width = area.GetProperty("width").GetInt32();
        Rectangle crop = new(area.GetProperty("x").GetInt32(), area.GetProperty("y").GetInt32(), width, width / 2);
        if (width < 160 || width > 1280 || width % 2 != 0 || crop.X < 0 || crop.Y < 22 ||
            crop.X > 1280 - width || crop.Y > 720 - crop.Height) { throw new InvalidDataException("Invalid shared crop"); }
        string description = pair.GetProperty("hint").GetString()!;
        Bitmap panel = new(880, 1024, PixelFormat.Format32bppArgb);
        try {
            using System.Drawing.Graphics g = System.Drawing.Graphics.FromImage(panel);
            g.Clear(Color.FromArgb(13, 17, 23));
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
            using Font tag = new("Arial", 34, FontStyle.Bold, GraphicsUnit.Pixel);
            using Font hint = new("Arial", 32, FontStyle.Regular, GraphicsUnit.Pixel);
            using SolidBrush accent = new(Color.FromArgb(255, 188, 24));
            if (string.IsNullOrWhiteSpace(description) || description.Any(char.IsControl) ||
                g.MeasureString(description, hint).Width > 840) { throw new InvalidDataException("Comparison hint does not fit"); }
            g.FillRectangle(accent, 0, 0, 880, 6);
            g.DrawString(description, hint, Brushes.White, 18, 17);
            DrawExample(g, first, crop, 76, "OFF", tag, Brushes.White);
            DrawExample(g, second, crop, 550, key == "MaxMultisamples" ? "4X" : "ON", tag, accent);
            return panel;
        } catch {
            panel.Dispose();
            throw;
        }
    }

    /// @brief Draw one unmodified source region and a high-contrast state marker with identical margins.
    private static void DrawExample(System.Drawing.Graphics g, Image source, Rectangle crop, int top,
                                    string state, Font label, Brush ink) {
        g.DrawImage(source, new Rectangle(20, top, 840, 420), crop, GraphicsUnit.Pixel);
        g.FillRectangle(Brushes.Black, 20, top, 113, 52);
        g.DrawString(state, label, ink, 32, top + 5);
    }
}
