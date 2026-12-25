using System.Security.Cryptography;
using System.Text;
using System.Xml.Linq;

namespace SubtitleSizeModBuilder;

/** @brief Extends the combined retail PC movie only, preserving stock profile logic and the graphics screen. */
internal static class AccessibilityMenuBuilder {
    /** @brief Identity of the stock decompiled PC main frame before changing its navigation edges. */
    private const string MainHash = "8136AED6E403D1A79B3C513E700F9ABD7195467A3514CDFB906EC8496FE4F67C";

    /** @brief Adds the native button and screen to a fresh combined structure, rejecting unexpected donor layouts. */
    public static void Build(string root, string output) {
        string mainPath = Path.Combine(root, "extracted/frontend/mainv2/frontend-mainv2-export/scripts/DefineSprite_393_ScreenMainPC/frame_1/DoAction.as");
        if (Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(mainPath))) != MainHash) {
            throw new InvalidDataException("Unexpected PC main menu script.");
        }
        string xml = Path.Combine(output, "MainV2.xml");
        XDocument document = XDocument.Load(xml, LoadOptions.PreserveWhitespace);
        XElement tags = document.Root?.Element("tags") ?? throw new InvalidDataException("Missing movie tags.");
        if (tags.Descendants().Attributes().Any(a => a.Name.LocalName.EndsWith("Id", StringComparison.OrdinalIgnoreCase) && a.Value == "1018") ||
            tags.Descendants("tags").Elements().Any(e => e.Value == "1018") ||
            tags.Descendants("names").Elements().Any(e => e.Value == "ScreenAccessibility")) {
            throw new InvalidDataException("Accessibility sprite already exists.");
        }
        AddMainButton(Sprite(tags, "393"));
        AddScreen(tags);
        using (StreamWriter writer = new(xml, false, new UTF8Encoding(false))) {
            document.Save(writer, SaveOptions.DisableFormatting);
        }
        string main = File.ReadAllText(mainPath)
            .Replace("this.AddItem(Continue,6,1,-1,-1);", "this.AddItem(Continue,7,1,-1,-1);")
            .Replace("this.AddItem(Exit,5,0,-1,-1);", "this.AddItem(Accessibility,5,7,-1,-1);\nthis.AddItem(Exit,6,0,-1,-1);");
        const string mainFrame = "DefineSprite_393_ScreenMainPC/frame_1/";
        const string screen = "DefineSprite_1018_ScreenAccessibility/";
        Write(output, mainFrame + "DoAction.as", main);
        Write(output, mainFrame + "PlaceObject2_117_GenericButton_52/CLIPACTIONRECORD onClipEvent(load).as", AccessibilityScripts.Button);
        Write(output, "ScreenAccessibility.as", "Object.registerClass(\"ScreenAccessibility\",rs.ui.Screen);");
        Write(output, screen + "frame_1/DoAction.as", AccessibilityScripts.Frame);
        Write(output, screen + "frame_15/DoAction.as", "stop();");
        for (int index = 0; index < 5; ++index) {
            int depth = 141 - index * 8;
            Write(output, screen + $"frame_1/PlaceObject2_290_List_Template_{depth}/CLIPACTIONRECORD onClipEvent(load).as", AccessibilityScripts.Row(index));
        }
    }

    /** @brief Requires a unique donor sprite and keeps initialization records separate from timeline tags. */
    private static XElement Sprite(XElement tags, string id) {
        return tags.Elements().Single(e => (string?)e.Attribute("type") == "DefineSpriteTag" && (string?)e.Attribute("spriteId") == id);
    }

    /** @brief Clones the Options animation into the free depth and moves Exit down one row throughout its complete timeline. */
    private static void AddMainButton(XElement main) {
        XElement timeline = main.Element("subTags") ?? throw new InvalidDataException("Missing main timeline.");
        if (timeline.Elements().Any(e => (int?)e.Attribute("depth") == 52)) {
            throw new InvalidDataException("Main menu depth 52 is occupied.");
        }
        foreach (XElement item in timeline.Elements().ToArray()) {
            int? depth = (int?)item.Attribute("depth");
            if (depth == 51) {
                Translate(item, 740);
            } else if (depth == 53) {
                XElement button = new(item);
                button.SetAttributeValue("depth", 52);
                if (button.Attribute("name") != null) {
                    button.SetAttributeValue("name", "Accessibility");
                }
                Translate(button, 740);
                item.AddBeforeSelf(button);
            }
        }
    }

    /** @brief Retains the graphics header, backing and first five native list controls with their entrance and exit animations. */
    private static void AddScreen(XElement tags) {
        XElement screen = new(Sprite(tags, "600"));
        screen.SetAttributeValue("spriteId", 1018);
        XElement timeline = screen.Element("subTags") ?? throw new InvalidDataException("Missing graphics timeline.");
        foreach (XElement item in timeline.Elements().ToArray()) {
            if ((int?)item.Attribute("depth") is not int depth || depth < 29 || depth > 141 || (141 - depth) % 8 != 0) {
                continue;
            }
            int index = (141 - depth) / 8;
            if (index >= 5) {
                item.Remove();
                continue;
            }
            if (item.Attribute("name") != null) {
                item.SetAttributeValue("name", $"CaptionRow{index}");
            }
            Translate(item, 480 + index * 320);
        }
        XElement export = new(tags.Elements().Single(e => (string?)e.Attribute("type") == "ExportAssetsTag" && e.Element("names")?.Value.Trim() == "ScreenOptionsGraphics"));
        export.Element("tags")!.Elements().Single().Value = "1018";
        export.Element("names")!.Elements().Single().Value = "ScreenAccessibility";
        XElement donor = tags.Elements().Single(e => (string?)e.Attribute("type") == "DoInitActionTag" && (string?)e.Attribute("spriteId") == "600");
        XElement registration = new(donor);
        registration.SetAttributeValue("spriteId", 1018);
        donor.AddAfterSelf(screen, export, registration);
    }

    /** @brief Offsets only placement matrices, leaving removal and visibility records untouched. */
    private static void Translate(XElement item, int offset) {
        if (item.Element("matrix")?.Attribute("translateY") is XAttribute y) {
            y.SetValue((int)y + offset);
        }
    }

    /** @brief Writes only the selected FFDec action slots under the fresh combined movie directory. */
    private static void Write(string output, string relative, string script) {
        string path = Path.Combine(output, "MainV2-scripts", relative);
        Directory.CreateDirectory(Path.GetDirectoryName(path) ?? throw new InvalidDataException("Missing action directory."));
        File.WriteAllText(path, script, new UTF8Encoding(false));
    }
}
