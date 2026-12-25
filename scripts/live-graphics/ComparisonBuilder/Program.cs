using System.Text.Json;
using HelenHook.Graphics;

try {
    if (args.Length != 3) { throw new ArgumentException("ComparisonBuilder INPUT.gfx comparisons.json OUTPUT.gfx"); }
    string root = Path.GetDirectoryName(Path.GetFullPath(args[1]))!;
    using JsonDocument document = JsonDocument.Parse(File.ReadAllBytes(args[1]));
    if (document.RootElement.GetProperty("build").GetString() != "steam-goty-1.0" ||
        document.RootElement.GetProperty("scene").GetString() != "FE_Benchmark") {
        throw new InvalidDataException("Expected the Asylum GOTY benchmark capture set");
    }
    SortedDictionary<int, Bitmap> panels = new();
    try {
        foreach (JsonElement pair in document.RootElement.GetProperty("comparisons").EnumerateArray()) {
            int row = ComparisonPanel.Row(pair.GetProperty("setting").GetString()!);
            if (panels.ContainsKey(row)) { throw new InvalidDataException("Duplicate comparison row"); }
            panels.Add(row, ComparisonPanel.Render(root, pair));
        }
        if (panels.Count == 0) { throw new InvalidDataException("No verified comparisons"); }
        string verifiedRows = string.Join(", ", panels.Keys);
        for (int row = 1; row <= 14; ++row) {
            if (!panels.ContainsKey(row)) { panels.Add(row, ComparisonPanel.Explanation(row)); }
        }
        ComparisonMovie.Write(args[0], args[2], panels);
        Console.WriteLine("Embedded comparison rows " + verifiedRows);
    } finally {
        foreach (Bitmap panel in panels.Values) { panel.Dispose(); }
    }
    return 0;
} catch (Exception error) when (error is InvalidDataException or IOException or ArgumentException or
                                JsonException or KeyNotFoundException or InvalidOperationException or FormatException) {
    Console.Error.WriteLine(error.Message);
    return 1;
}
