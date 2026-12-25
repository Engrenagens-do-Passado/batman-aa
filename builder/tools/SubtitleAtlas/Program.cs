using System.Security.Cryptography;
using helengine.demake.unreal3;

/// @brief Generate a local BGRA8 DDS from the verified GOTY English UI font without modifying the game.
internal static class Program {
    /// @brief Original DXT5 page dimensions in the verified Startup_INT package.
    const int SourceSize = 256;
    /// @brief The subtitle policy expects four times the original glyph resolution on each axis.
    const int Size = SourceSize * 4;
    /// @brief Identifies the physical package before accessing build-specific expanded offsets.
    const string StartupHash = "C8F790A254E953393B314DE4873CA82B96B383E0E42258B2C1982C690577F384";
    /// @brief Same original block digest as the live D3D9 texture selector.
    const string PageHash = "1066350EBF66BDC41F114C71E22248A878C15C846BEC792545415F18B21FF583";

    /// @brief Validate the export boundaries and compressed mip separately from the package identity.
    static byte[] ReadPage(string file) {
        byte[] data = File.ReadAllBytes(file);
        if (Convert.ToHexString(SHA256.HashData(data)) != StartupHash) {
            throw new InvalidDataException("Expected the Steam GOTY Startup_INT.upk package.");
        }
        PropertyPackage package = new("Startup_INT.upk", data);
        var export = package.Table.Exports.Single(item => item.Kind == "Texture2D" && item.Name == "MediumFont_PageA");
        if (export.Offset != 787745 || export.Bytes != 65812) { throw new InvalidDataException("Unexpected font layout."); }
        ReadOnlySpan<byte> page = package.ExpandedData.Span.Slice(export.Offset + 252, SourceSize * SourceSize);
        if (Convert.ToHexString(SHA256.HashData(page)) != PageHash) { throw new InvalidDataException("Wrong font mip."); }
        return TexturePixels.Rgba("PF_DXT5", SourceSize, SourceSize, page);
    }

    /// @brief Sample straight RGBA channels at pixel centers with clamped edges and integer bilinear weights.
    static byte[] Scale(byte[] page) {
        byte[] result = new byte[Size * Size * 4];
        for (int y = 0; y < Size; ++y) {
            int v = Math.Clamp(2*y - 3, 0, (SourceSize - 1)*8);
            int row = v / 8, next = Math.Min(row + 1, SourceSize - 1), dy = v % 8;
            for (int x = 0; x < Size; ++x) {
                int u = Math.Clamp(2*x - 3, 0, (SourceSize - 1)*8);
                int left = u / 8, right = Math.Min(left + 1, SourceSize - 1), dx = u % 8;
                for (int channel = 0; channel < 4; ++channel) {
                    int top = page[(row*SourceSize + left)*4 + channel]*(8-dx) + page[(row*SourceSize + right)*4 + channel]*dx;
                    int bottom = page[(next*SourceSize + left)*4 + channel]*(8-dx) + page[(next*SourceSize + right)*4 + channel]*dx;
                    int bgra = channel == 3 ? 3 : 2 - channel;
                    result[(y*Size + x)*4 + bgra] = (byte)((top*(8-dy) + bottom*dy + 32) / 64);
                }
            }
        }
        return result;
    }

    /// @brief Write a single non-mipmapped DDS only after validating both source data and destination.
    static int Main(string[] args) {
        try {
            if (args.Length != 2) { throw new ArgumentException("SubtitleAtlas <Startup_INT.upk> <new.dds>"); }
            DirectoryInfo cooked = new FileInfo(args[0]).Directory!;
            string destination = Path.GetFullPath(args[1]);
            if (!destination.EndsWith(".dds", StringComparison.OrdinalIgnoreCase) ||
                destination.StartsWith(cooked.FullName + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) ||
                (cooked.Name.Equals("CookedPC", StringComparison.OrdinalIgnoreCase) &&
                 destination.StartsWith(cooked.Parent!.Parent!.FullName + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))) {
                throw new ArgumentException("Write a new DDS outside the game installation.");
            }
            byte[] pixels = Scale(ReadPage(args[0]));
            using BinaryWriter writer = new(File.Open(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None));
            uint[] header = [0x20534444,124,0x100F,Size,Size,Size*4,0,0,
                0,0,0,0,0,0,0,0,0,0,0,32,0x41,0,32,0xff0000,0xff00,0xff,0xff000000,0x1000,0,0,0,0];
            foreach (uint field in header) { writer.Write(field); }
            writer.Write(pixels);
            return 0;
        } catch (Exception error) when (error is IOException or InvalidDataException or ArgumentException or UnauthorizedAccessException or InvalidOperationException) {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}
