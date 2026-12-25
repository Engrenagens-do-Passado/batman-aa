using System.Text.Json;
using helengine.demake.unreal3;

/// @brief Audits English Asylum GOTY conversations and voice banks offline without exporting dialogue or audio.
internal static class AsylumSpeakerAudit {
    /// @brief Each English sidecar is paired only with its sibling of the same base name.
    private const string Suffix = "_LOC_INT.upk";

    /// @brief The serialized network index precedes tagged properties in the inspected Asylum classes.
    private const int PropertyOffset = 4;

    /// @brief Read the complete corpus before writing JSON so a schema failure cannot produce a partial catalog.
    public static void Main(string[] args) {
        if (args.Length != 1) {
            throw new ArgumentException("Pass the Asylum GOTY CookedPC directory.");
        }
        string root = Path.GetFullPath(args[0]);
        string[] files = Directory.GetFiles(root, "*" + Suffix, SearchOption.AllDirectories);
        if (files.Length == 0) {
            throw new InvalidDataException("No English localization packages found.");
        }

        using MemoryStream catalog = new();
        using (Utf8JsonWriter writer = new(catalog, new JsonWriterOptions { Indented = true })) {
            writer.WriteStartArray();
            foreach (string file in files.Order(StringComparer.Ordinal)) {
                WritePackage(writer, root, file);
            }
            writer.WriteEndArray();
        }
        using Stream output = Console.OpenStandardOutput();
        catalog.WriteTo(output);
    }

    /// @brief Reject packages with different property framing from the inspected PC release.
    private static PropertyPackage ReadPackage(string file) {
        PropertyPackage package = new(Path.GetFileName(file), File.ReadAllBytes(file));
        if (package.Version is not (576, 21, false)) {
            throw new InvalidDataException($"Unexpected Asylum package version in {file}");
        }
        return package;
    }

    /// @brief Keep export IDs scoped to both package hashes, including identical objects cooked into several maps.
    private static void WritePackage(Utf8JsonWriter writer, string root, string file) {
        string stem = file[..^Suffix.Length];
        string[] sources = new[] { ".umap", ".upk", ".u" }.Select(ext => stem + ext).Where(File.Exists).ToArray();
        if (sources.Length != 1) {
            throw new InvalidDataException($"Expected one sibling for {file}");
        }
        PropertyPackage source = ReadPackage(sources[0]);
        PropertyPackage localized = ReadPackage(file);
        writer.WriteStartObject();
        writer.WriteString("source", Path.GetRelativePath(root, sources[0]).Replace('\\', '/'));
        writer.WriteString("sourceHash", source.Table.Sha256);
        writer.WriteString("localized", Path.GetRelativePath(root, file).Replace('\\', '/'));
        writer.WriteString("localizedHash", localized.Table.Sha256);
        Dictionary<string, int> waves = WriteWaves(writer, localized);

        writer.WriteStartArray("lines");
        foreach (PackageTable.Export item in source.Table.Exports.Where(e => e.Kind == "RScriptConversation")) {
            if (item.Name == "Default__RScriptConversation") {
                continue;
            }
            PropertyTag lines = source.ReadTagged(item.Id, PropertyOffset).Items.Single(t => t.Name.Text == "ConversationLines");
            int number = 0;
            foreach (TaggedProperties line in TaggedPropertyValueReader.ReadTaggedStructArray(
                source, item.Id, lines, TaggedStructInterpretation.ConfirmedTaggedProperties)) {
                WriteLine(writer, source, item.Id, ++number, line, waves);
            }
        }
        writer.WriteEndArray();
        writer.WriteStartArray("barks");
        foreach (PackageTable.Export bank in source.Table.Exports.Where(e => e.Kind == "RBarkSet" && e.Name != "Default__RBarkSet")) {
            WriteBarks(writer, source, bank.Id, waves);
        }
        writer.WriteEndArray();
        WriteActions(writer, source, waves);
        writer.WriteEndObject();
    }

    /// @brief Index exact Engine wave paths and count nonblank primary subtitle texts independently of speaker evidence.
    private static Dictionary<string, int> WriteWaves(Utf8JsonWriter writer, PropertyPackage localized) {
        PackageTable table = localized.Table;
        Dictionary<string, int> waves = new(StringComparer.Ordinal);
        string prefix = Path.GetFileNameWithoutExtension(table.File) + ".";
        writer.WriteStartArray("waves");
        foreach (PackageTable.Export wave in table.Exports.Where(e => e.Kind == "SoundNodeWave")) {
            string path = table.ObjectPath(wave.Id);
            if (wave.Parent <= 0 || table.Exports[wave.Parent - 1] is not { Kind: "Package", Parent: 0 } ||
                table.ObjectPath(wave.Class) != "Engine.SoundNodeWave" || !path.StartsWith(prefix, StringComparison.Ordinal)) {
                throw new InvalidDataException($"Unexpected wave ownership in {path}");
            }
            string key = path[prefix.Length..];
            waves.Add(key, wave.Id);
            PropertyTag[] tags = localized.ReadTagged(wave.Id, PropertyOffset).Items;
            PropertyTag? subtitles = tags.SingleOrDefault(t => t.Name.Text == "Subtitles");
            int count = 0;
            if (subtitles != null) {
                foreach (TaggedProperties row in TaggedPropertyValueReader.ReadTaggedStructArray(
                    localized, wave.Id, subtitles, TaggedStructInterpretation.ConfirmedTaggedProperties)) {
                    PropertyTag? text = row.Items.SingleOrDefault(t => t.Name.Text == "Text");
                    if (text != null && !string.IsNullOrWhiteSpace(TaggedPropertyValueReader.ReadString(localized, wave.Id, text))) {
                        ++count;
                    }
                }
            }
            writer.WriteStartObject();
            writer.WriteNumber("id", wave.Id);
            writer.WriteString("path", key);
            writer.WriteNumber("subtitleCount", count);
            writer.WriteEndObject();
        }
        writer.WriteEndArray();
        return waves;
    }

    /// @brief Preserve each one-based conversation line and all possible wave IDs without predicting a random choice.
    private static void WriteLine(Utf8JsonWriter writer, PropertyPackage source, int conversation, int number,
        TaggedProperties line, IReadOnlyDictionary<string, int> waves) {
        NativeName name = (NativeName)line.Items.Single(t => t.Name.Text == "CharacterName").Value!;
        if (name.Text == "None" || string.IsNullOrWhiteSpace(name.Text)) {
            throw new InvalidDataException($"Invalid speaker in {source.Table.File} #{conversation} line {number}");
        }
        writer.WriteStartObject();
        writer.WriteNumber("conversation", conversation);
        writer.WriteNumber("line", number);
        writer.WriteString("character", name.Text);
        WriteCue(writer, source, line.Items.Single(t => t.Name.Text == "Cue"), waves);
        writer.WriteEndObject();
    }

    /// @brief Record the voice preset separately from the actor. Multiple pawns can share a combat voice.
    private static void WriteBarks(Utf8JsonWriter writer, PropertyPackage source, int bank,
        IReadOnlyDictionary<string, int> waves) {
        PropertyTag voices = source.ReadTagged(bank, PropertyOffset).Items.Single(t => t.Name.Text == "Voice");
        foreach (TaggedProperties voice in TaggedPropertyValueReader.ReadTaggedStructArray(
            source, bank, voices, TaggedStructInterpretation.ConfirmedTaggedProperties)) {
            NativeName type = (NativeName)voice.Items.Single(t => t.Name.Text == "voicetype").Value!;
            if (type.Text == "None" || string.IsNullOrWhiteSpace(type.Text)) {
                throw new InvalidDataException($"Missing voice type in {source.Table.File} #{bank}");
            }
            PropertyTag barks = voice.Items.Single(t => t.Name.Text == "Bark");
            int number = 0;
            foreach (TaggedProperties bark in TaggedPropertyValueReader.ReadTaggedStructArray(
                source, bank, barks, TaggedStructInterpretation.ConfirmedTaggedProperties)) {
                writer.WriteStartObject();
                writer.WriteNumber("bank", bank);
                writer.WriteString("voiceType", type.Text);
                writer.WriteNumber("bark", ++number);
                WriteCue(writer, source, bark.Items.Single(t => t.Name.Text == "BarkAudio"), waves);
                writer.WriteEndObject();
            }
        }
    }

    /// @brief Inventory Kismet playback and links for review. A target can be a loudspeaker or change during play.
    private static void WriteActions(Utf8JsonWriter writer, PropertyPackage source, IReadOnlyDictionary<string, int> waves) {
        writer.WriteStartArray("actions");
        foreach (PackageTable.Export action in source.Table.Exports) {
            if (action.Name.StartsWith("Default__", StringComparison.Ordinal) || action.Kind is not
                ("RBMSeqAct_PlaySpeech" or "RSeqAct_PlaySpeechConversation" or "RSeqAct_ConversationDialogue" or
                 "RSeqAct_RadioDialogueLine" or "RSeqAct_PlantDialogueLine" or "RSeqAct_VoiceOfArkham")) {
                continue;
            }
            PropertyTag[] tags = source.ReadTagged(action.Id, PropertyOffset).Items;
            writer.WriteStartObject();
            writer.WriteNumber("id", action.Id);
            writer.WriteString("kind", action.Kind);
            foreach (PropertyTag flag in tags.Where(t => t.Name.Text is "bSubtitles" or "bIsThought")) {
                writer.WriteBoolean(flag.Name.Text, (bool)flag.Value!);
            }
            if (tags.SingleOrDefault(t => t.Name.Text == "Conversation")?.Value is NativeObjectReference conversation) {
                writer.WriteNumber("conversation", conversation.Index);
            }
            PropertyTag? cue = tags.SingleOrDefault(t => t.Name.Text is "DialogueCue" or "Speech" or "LineToSpeak");
            if (cue != null) {
                WriteCue(writer, source, cue, waves, allowFmodOnly: true);
            }
            WriteLinks(writer, source, action.Id, tags.SingleOrDefault(t => t.Name.Text == "VariableLinks"));
            writer.WriteEndObject();
        }
        writer.WriteEndArray();
    }

    /// @brief Export package-local variable IDs and their link labels without promoting a label to a speaker.
    private static void WriteLinks(Utf8JsonWriter writer, PropertyPackage source, int action, PropertyTag? links) {
        writer.WriteStartArray("links");
        if (links != null) {
            foreach (TaggedProperties link in TaggedPropertyValueReader.ReadTaggedStructArray(
                source, action, links, TaggedStructInterpretation.ConfirmedTaggedProperties)) {
                PropertyTag label = link.Items.Single(t => t.Name.Text == "LinkDesc");
                writer.WriteStartObject();
                writer.WriteString("label", TaggedPropertyValueReader.ReadString(source, action, label));
                writer.WriteStartArray("variables");
                PropertyTag? variables = link.Items.SingleOrDefault(t => t.Name.Text == "LinkedVariables");
                if (variables != null) {
                    foreach (var entry in ObjectReferenceArrayReader.Read(source, action, variables,
                        ObjectReferenceArrayInterpretation.ConfirmedObjectReferences).Items) {
                        int id = entry.Reference.Index;
                        if (id <= 0 || id > source.Table.Exports.Length) {
                            throw new InvalidDataException($"Unexpected target {id} in {source.Table.File} #{action}");
                        }
                        writer.WriteStartObject();
                        writer.WriteNumber("id", id);
                        writer.WriteString("kind", source.Table.Exports[id - 1].Kind);
                        writer.WriteEndObject();
                    }
                }
                writer.WriteEndArray();
                writer.WriteEndObject();
            }
        }
        writer.WriteEndArray();
    }

    /// @brief Keep the native cue and localized choices together. Some actions play only a local FMOD effect.
    private static void WriteCue(Utf8JsonWriter writer, PropertyPackage source, PropertyTag reference,
        IReadOnlyDictionary<string, int> waves, bool allowFmodOnly = false) {
        if (reference.Value is not NativeObjectReference sound || sound.Index <= 0 ||
            sound.Index > source.Table.Exports.Length || source.Table.Exports[sound.Index - 1].Kind != "SoundCue") {
            throw new InvalidDataException($"Invalid {reference.Name.Text} in {source.Table.File} at {reference.Offset}");
        }
        int cue = sound.Index;
        writer.WriteNumber("cue", cue);
        PropertyTag[] tags = source.ReadTagged(cue, PropertyOffset).Items;
        PropertyTag? first = tags.SingleOrDefault(t => t.Name.Text == "FirstNode");
        if (first == null) {
            if (!allowFmodOnly || tags.SingleOrDefault(t => t.Name.Text == "FMODSound")?.Value is not NativeObjectReference fmod ||
                fmod.Index <= 0 || source.Table.Exports[fmod.Index - 1].Kind != "RFMODSound") {
                throw new InvalidDataException($"Missing first node in {source.Table.File} cue #{cue}");
            }
            writer.WriteNumber("fmodSound", fmod.Index);
            return;
        }
        int node = ((NativeObjectReference)first.Value!).Index;
        int[] imports = WaveImports(source, node);
        writer.WriteNumber("firstNode", node);
        writer.WriteStartArray("waveIds");
        foreach (int import in imports) {
            writer.WriteNumberValue(ResolveWave(source.Table, import, waves));
        }
        writer.WriteEndArray();
    }

    /// @brief Accept only the two observed layouts, a direct wave import or a single random selector with wave children.
    private static int[] WaveImports(PropertyPackage source, int node) {
        if (node < 0) {
            return [node];
        }
        if (node == 0 || source.Table.Exports[node - 1].Kind != "SoundNodeRandom") {
            throw new InvalidDataException($"Unsupported sound node {node} in {source.Table.File}");
        }
        PropertyTag children = source.ReadTagged(node, PropertyOffset).Items.Single(t => t.Name.Text == "ChildNodes");
        int[] imports = ObjectReferenceArrayReader.Read(source, node, children,
            ObjectReferenceArrayInterpretation.ConfirmedObjectReferences).Items.Select(i => i.Reference.Index).ToArray();
        if (imports.Length == 0) {
            throw new InvalidDataException($"Empty random selector {node} in {source.Table.File}");
        }
        return imports;
    }

    /// @brief Asylum imports a wave under a local package export. Match the full virtual path inside this sibling only.
    private static int ResolveWave(PackageTable table, int id, IReadOnlyDictionary<string, int> waves) {
        if (id >= 0 || id < -table.Imports.Length) {
            throw new InvalidDataException($"Expected a wave import in {table.File} at {id}");
        }
        PackageTable.Import wave = table.Imports[-id - 1];
        if (wave.Kind != "SoundNodeWave" || wave.ClassPackage != "Engine" || wave.Parent <= 0 ||
            table.Exports[wave.Parent - 1] is not { Kind: "Package", Parent: 0 } ||
            !waves.TryGetValue(table.ObjectPath(id), out int export)) {
            throw new InvalidDataException($"Unresolved wave {table.ObjectPath(id)} in {table.File}");
        }
        return export;
    }
}
