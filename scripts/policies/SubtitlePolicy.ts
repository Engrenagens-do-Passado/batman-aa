namespace BatmanPolicy {
    /** @brief Converts Batman's menu and persisted font states without accessing files or native hooks. */
    export class SubtitlePolicy {
        /** @brief Exact scales consumed by the existing global subtitle hook, indexed by validated menu state. */
        private static readonly Scales: readonly number[] = Object.freeze([1, 1.5, 2, 4, 6, 8]);

        /** @brief Returns the native scale for one supported integer menu state; invalid states throw. */
        public static Scale(state: number): number {
            SubtitlePolicy.RequireState(state);
            return SubtitlePolicy.Scales[state];
        }

        /** @brief Encodes the menu state as Engine.HUD.ConsoleFontSize without performing persistence. */
        public static FontSize(state: number): number {
            SubtitlePolicy.RequireState(state);
            return state + 5;
        }

        /** @brief Decodes only supported saved font sizes; missing or corrupt values must be reported by the caller. */
        public static State(fontSize: number): number {
            if (!Number.isInteger(fontSize) || fontSize < 5 || fontSize > 10) {
                throw new Error('Subtitle font size must be an integer from 5 through 10');
            }
            return fontSize - 5;
        }

        /** @brief Prevents invalid indexes, coercion and fractional/ nonfinite states from reaching either mapping. */
        private static RequireState(state: number): void {
            if (!Number.isInteger(state) || state < 0 || state > 5) {
                throw new Error('Subtitle state must be an integer from 0 through 5');
            }
        }
    }
}
