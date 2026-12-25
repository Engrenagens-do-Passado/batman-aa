namespace HelenHook.Graphics;

/// @brief Emit the most significant bit first, as required by GFx rectangle, matrix and shape records.
internal sealed class SwfBits(BinaryWriter output) {
    /// @brief Unfinished byte. Padding on the right stays zero.
    private byte Pending;
    /// @brief Number of occupied high bits in the unfinished byte.
    private int Count;

    /// @brief Encode a field, including the low two's-complement bits of signed shape deltas.
    internal void Put(int value, int width) {
        for (int bit = width - 1; bit >= 0; --bit) {
            Pending |= (byte)(((value >> bit) & 1) << (7 - Count));
            if (++Count == 8) { Align(); }
        }
    }

    /// @brief Complete the current record on a byte boundary.
    internal void Align() {
        if (Count == 0) { return; }
        output.Write(Pending);
        Count = 0;
        Pending = 0;
    }

    /// @brief Write an unrotated matrix. The scale converts source texels to stage twips.
    internal void Matrix(int x, int y, int scale) {
        Put(scale == 1 ? 0 : 1, 1);
        if (scale != 1) {
            Put(23, 5);
            Put(scale << 16, 23);
            Put(scale << 16, 23);
        }
        Put(0, 1);
        Put(16, 5);
        Put(x, 16);
        Put(y, 16);
        Align();
    }

    /// @brief Write one axis-aligned edge with signed deltas fitting the preview's 16-bit coordinate limits.
    internal void Edge(bool vertical, int length) {
        Put(3, 2);
        Put(14, 4);
        Put(0, 1);
        Put(vertical ? 1 : 0, 1);
        Put(length, 16);
    }
}
