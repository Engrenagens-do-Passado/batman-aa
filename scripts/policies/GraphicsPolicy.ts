namespace BatmanPolicy {
    /** @brief Owns Batman's normalized graphics encodings and presets; cannot perform native or persistent mutations. */
    export class GraphicsPolicy {
        /** @brief Valid normalized MSAA states in direct-menu order; 16x deliberately uses state 5. */
        private static readonly MsaaStates: readonly number[] = Object.freeze([0, 1, 2, 3, 5]);
        /** @brief Native sample counts parallel to MsaaStates; disabled MSAA is written as 1. */
        private static readonly MsaaSamples: readonly number[] = Object.freeze([1, 2, 4, 8, 16]);
        /** @brief Configuration keys in direct-ABI order; PhysX belongs to Engine.Engine, all others to SystemSettings. */
        private static readonly Keys: readonly string[] = Object.freeze([
            'Fullscreen', 'UseVsync', 'MaxMultisamples', 'Bloom', 'DynamicShadows', 'MotionBlur',
            'Distortion', 'FogVolumes', 'DisableSphericalHarmonicLights', 'AmbientOcclusion',
            'PhysXLevel', 'Stereo', 'ResX', 'ResY'
        ]);
        /** @brief Seven effect toggles, in ABI field order 3 through 9, for retail Low through Very High. */
        private static readonly Presets: readonly (readonly number[])[] = Object.freeze([
            Object.freeze([0, 0, 0, 0, 0, 0, 0]),
            Object.freeze([1, 1, 0, 0, 0, 0, 0]),
            Object.freeze([1, 1, 1, 1, 1, 1, 0]),
            Object.freeze([1, 1, 1, 1, 1, 1, 1])
        ]);

        /** @brief Encodes one normalized direct-ABI value; rejects legacy MSAA aliases and invalid native integers. */
        public static Encode(field: number, value: number): number {
            GraphicsPolicy.RequireField(field);
            GraphicsPolicy.RequireInteger(value);
            if (field === 2) {
                const index = GraphicsPolicy.MsaaStates.indexOf(value);
                if (index < 0) { throw new Error('Unsupported normalized MSAA state'); }
                return GraphicsPolicy.MsaaSamples[index];
            } else if (field === 10) {
                if (value > 2) { throw new Error('PhysX level must be Off, Normal or High'); }
            } else if (field === 12 || field === 13) {
                if (value === 0) { throw new Error('Resolution dimensions must be positive'); }
            } else if (value > 1) {
                throw new Error('Graphics toggle must be zero or one');
            }
            return field === 8 ? 1 - value : value;
        }

        /** @brief Decodes a native/INI integer, accepting both zero and one as disabled MSAA without coercion. */
        public static Decode(field: number, value: number): number {
            GraphicsPolicy.RequireField(field);
            GraphicsPolicy.RequireInteger(value);
            if (field === 2) {
                if (value === 0) { return 0; }
                const index = GraphicsPolicy.MsaaSamples.indexOf(value);
                if (index < 0) { throw new Error('Unsupported encoded MSAA sample count'); }
                return GraphicsPolicy.MsaaStates[index];
            }
            const normalized = field === 8 ? 1 - value : value;
            GraphicsPolicy.Encode(field, normalized);
            return normalized;
        }

        /** @brief Returns a frozen preset-adjusted copy; display, VSync, MSAA, PhysX and Stereo remain unchanged. */
        public static Preset(draft: readonly number[], level: number): readonly number[] {
            GraphicsPolicy.RequireDraft(draft);
            if (!Number.isInteger(level) || level < 0 || level > 3) {
                throw new Error('Detail preset must be an integer from zero through three');
            }
            const selected = draft.slice();
            for (let index = 0; index < 7; ++index) {
                selected[index + 3] = GraphicsPolicy.Presets[level][index];
            }
            return Object.freeze(selected);
        }

        /** @brief Derives the exact retail preset from all seven effects, returning Custom (4) for unmatched combinations. */
        public static DetailLevel(draft: readonly number[]): number {
            GraphicsPolicy.RequireDraft(draft);
            for (let level = 0; level < GraphicsPolicy.Presets.length; ++level) {
                let matches = true;
                for (let index = 0; index < 7; ++index) {
                    if (draft[index + 3] !== GraphicsPolicy.Presets[level][index]) { matches = false; }
                }
                if (matches) { return level; }
            }
            return 4;
        }

        /** @brief Derives UE3 DetailMode from effects, including Custom selections, without treating Custom as a preset. */
        public static DetailMode(draft: readonly number[]): number {
            GraphicsPolicy.RequireDraft(draft);
            if (draft[9] === 1) { return 2; }
            for (let field = 3; field < 9; ++field) {
                if (draft[field] === 1) { return 1; }
            }
            return 0;
        }

        /** @brief Describes only supported changes after complete validation; never authorizes or executes native writes. */
        public static Plan(baseline: readonly number[], draft: readonly number[], supportedMask: number): readonly GraphicsEdit[] {
            GraphicsPolicy.RequireDraft(baseline);
            GraphicsPolicy.RequireDraft(draft);
            if (!Number.isInteger(supportedMask) || supportedMask < 0 || supportedMask > 16383) {
                throw new Error('Supported fields must be a fourteen-bit integer mask');
            }
            const edits: GraphicsEdit[] = [];
            for (let field = 0; field < 14; ++field) {
                if (baseline[field] === draft[field]) { continue; }
                if (field === 11 || (supportedMask & (1 << field)) === 0) {
                    throw new Error(GraphicsPolicy.Keys[field] + ' has no supported live application path');
                }
                edits.push(Object.freeze({
                    Field: field,
                    Section: field === 10 ? 'Engine.Engine' : 'SystemSettings',
                    Key: GraphicsPolicy.Keys[field],
                    Value: GraphicsPolicy.Encode(field, draft[field])
                }));
            }
            return Object.freeze(edits);
        }

        /** @brief Requires a complete direct-ABI draft and validates every field before producing any derived output. */
        private static RequireDraft(draft: readonly number[]): void {
            if (!Array.isArray(draft) || draft.length !== 14) {
                throw new Error('Graphics draft must contain exactly fourteen values');
            }
            for (let field = 0; field < 14; ++field) { GraphicsPolicy.Encode(field, draft[field]); }
        }

        /** @brief Restricts operations to the fourteen editable fields; observation-only and malformed identifiers fail. */
        private static RequireField(field: number): void {
            if (!Number.isInteger(field) || field < 0 || field >= 14) {
                throw new Error('Unknown editable graphics field');
            }
        }

        /** @brief Enforces the nonnegative signed 32-bit native range before conversions or arithmetic. */
        private static RequireInteger(value: number): void {
            if (!Number.isInteger(value) || value < 0 || value > 2147483647) {
                throw new Error('Graphics value must be a nonnegative signed 32-bit integer');
            }
        }
    }
}
