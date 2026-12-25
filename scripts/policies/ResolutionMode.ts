namespace BatmanPolicy {
    /** @brief Owned positive pixel pair used by resolution presentation policy; contains no native device or window identity. */
    export class ResolutionMode {
        /** @brief Horizontal pixels in the engine's positive signed-integer domain. */
        public readonly Width: number;
        /** @brief Vertical pixels in the engine's positive signed-integer domain. */
        public readonly Height: number;
        /** @brief Rejects missing, fractional and out-of-domain dimensions instead of inventing a mode. */
        public constructor(width: number, height: number) {
            if (typeof width !== 'number' || !isFinite(width) || Math.floor(width) !== width || width <= 0 || width > 2147483647 ||
                typeof height !== 'number' || !isFinite(height) || Math.floor(height) !== height || height <= 0 || height > 2147483647) {
                throw new Error('Resolution dimensions must be positive native integers');
            }
            this.Width = width;
            this.Height = height;
        }
    }
}
