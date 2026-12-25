using System.Buffers.Binary;
using System.Drawing.Imaging;
using System.IO.Compression;
using System.Runtime.InteropServices;
using System.Text;

namespace HelenHook.Graphics;

/// @brief Extend the compiled uncompressed MainV2 movie with named, noninteractive clips in the graphics screen only.
internal static class ComparisonMovie {
    /// @brief Verified graphics screen symbol of the combined Steam Asylum build.
    private const ushort ScreenId = 600;
    /// @brief Character IDs reserved outside the pinned movie's original symbol range.
    private const int FirstId = 2000;

    /// @brief Write a complete long-form SWF tag, including the payload byte count.
    private static void Tag(BinaryWriter output, int code, byte[] bytes) {
        output.Write(checked((ushort)((code << 6) | 63)));
        output.Write(bytes.Length);
        output.Write(bytes);
    }

    /// @brief Encode an opaque 32-bit RGB panel without a runtime file lookup or a JPEG decoder.
    private static byte[] ImageData(ushort id, Bitmap image) {
        using MemoryStream buffer = new();
        using BinaryWriter output = new(buffer);
        output.Write(id);
        output.Write((byte)5);
        output.Write(checked((ushort)image.Width));
        output.Write(checked((ushort)image.Height));
        using (ZLibStream compressed = new(buffer, CompressionLevel.SmallestSize, true)) {
            BitmapData pixels = image.LockBits(new Rectangle(0, 0, image.Width, image.Height),
                ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            try {
                byte[] row = new byte[image.Width * 4];
                for (int y = 0; y < image.Height; ++y) {
                    Marshal.Copy(pixels.Scan0 + y * pixels.Stride, row, 0, row.Length);
                    for (int p = 0; p < row.Length; p += 4) {
                        Array.Reverse(row, p, 4);
                    }
                    compressed.Write(row);
                }
            } finally {
                image.UnlockBits(pixels);
            }
        }
        return buffer.ToArray();
    }

    /// @brief Fill one rectangular shape with the entire two-times-resolution texture, clipped at the edges.
    private static byte[] Shape(ushort id, int width, int height) {
        using MemoryStream buffer = new();
        using BinaryWriter output = new(buffer);
        output.Write(id);
        SwfBits bits = new(output);
        bits.Put(16, 5);
        bits.Put(0, 16);
        bits.Put(width, 16);
        bits.Put(0, 16);
        bits.Put(height, 16);
        bits.Align();
        output.Write((byte)1);
        output.Write((byte)0x41);
        output.Write((ushort)(id - 1));
        bits.Matrix(0, 0, 10);
        output.Write((byte)0);
        bits.Put(1, 4);
        bits.Put(0, 4);
        bits.Put(4, 6);
        bits.Put(1, 1);
        bits.Edge(false, width);
        bits.Edge(true, height);
        bits.Edge(false, -width);
        bits.Edge(true, -height);
        bits.Put(0, 6);
        bits.Align();
        return buffer.ToArray();
    }

    /// @brief Give each row clip a stable instance name before the controller's first frame runs.
    private static byte[] Placement(ushort symbol, ushort depth, int x, int y, string? name) {
        using MemoryStream buffer = new();
        using BinaryWriter output = new(buffer);
        output.Write((byte)(name == null ? 6 : 38));
        output.Write(depth);
        output.Write(symbol);
        new SwfBits(output).Matrix(x, y, 1);
        if (name != null) { output.Write(Encoding.ASCII.GetBytes(name + "\0")); }
        return buffer.ToArray();
    }

    /// @brief Place a shape inside a one-frame clip because ActionScript controls visibility on movie clips.
    private static byte[] Sprite(ushort id) {
        using MemoryStream buffer = new();
        using BinaryWriter output = new(buffer);
        output.Write(id);
        output.Write((ushort)1);
        Tag(output, 26, Placement((ushort)(id - 1), 1, 0, 0, null));
        output.Write((ushort)64);
        output.Write((ushort)0);
        return buffer.ToArray();
    }

    /// @brief Preserve all compiled actions and insert only new assets and placements before the graphics screen's timeline.
    internal static void Write(string input, string destination, SortedDictionary<int, Bitmap> panels) {
        using BinaryReader source = new(File.OpenRead(input));
        byte[] header = source.ReadBytes(21);
        if (header.Length != 21 || !header.AsSpan(0, 4).SequenceEqual("GFX\u0008"u8) ||
            BinaryPrimitives.ReadUInt32LittleEndian(header.AsSpan(4)) != source.BaseStream.Length || header[8] >> 3 != 16) {
            throw new InvalidDataException("Expected uncompressed Asylum MainV2");
        }
        using MemoryStream result = new();
        using BinaryWriter output = new(result);
        output.Write(header);
        bool found = false;
        while (source.BaseStream.Position < source.BaseStream.Length) {
            ushort tag = source.ReadUInt16();
            int code = tag >> 6;
            int size = tag & 63;
            if (size == 63) { size = source.ReadInt32(); }
            if (size < 0 || size > source.BaseStream.Length - source.BaseStream.Position) {
                throw new InvalidDataException("Truncated MainV2 tag");
            }
            byte[] data = source.ReadBytes(size);
            if (code is 2 or 6 or 7 or 10 or 11 or 14 or 20 or 21 or 22 or 32 or 33 or 34 or 35 or 36 or 37 or 39 or 46 or 48 or 75 or 83 or 84 or 1001) {
                int character = BinaryPrimitives.ReadUInt16LittleEndian(data);
                if (character >= FirstId && character < FirstId + 45) { throw new InvalidDataException("Occupied comparison symbol"); }
            }
            if (code == 39 && BinaryPrimitives.ReadUInt16LittleEndian(data) == ScreenId) {
                if (found) { throw new InvalidDataException("Duplicate graphics screen"); }
                found = true;
                using MemoryStream screen = new();
                using BinaryWriter timeline = new(screen);
                timeline.Write(data, 0, 4);
                foreach (var entry in panels) {
                    int row = entry.Key;
                    ushort image = checked((ushort)(FirstId + row * 3));
                    ushort shape = (ushort)(image + 1);
                    ushort clip = (ushort)(image + 2);
                    Tag(output, 36, ImageData(image, entry.Value));
                    Tag(output, 32, Shape(shape, entry.Value.Width * 10, entry.Value.Height * 10));
                    Tag(output, 39, Sprite(clip));
                    Tag(timeline, 26, Placement(clip, (ushort)(160 + row), 2400, -4960, "Comparison" + row));
                }
                timeline.Write(data, 4, data.Length - 4);
                Tag(output, code, screen.ToArray());
            } else {
                output.Write(tag);
                if ((tag & 63) == 63) { output.Write(size); }
                output.Write(data);
            }
        }
        if (!found) { throw new InvalidDataException("Missing graphics screen"); }
        result.Position = 4;
        output.Write(checked((uint)result.Length));
        using FileStream target = new(destination, FileMode.CreateNew);
        result.WriteTo(target);
    }
}
