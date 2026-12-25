/// <reference path="ResolutionMode.ts" />

namespace BatmanPolicy {
    /** @brief Keeps Batman's choice policy outside the DLL, separating fitting window sizes from driver-supported fullscreen modes. */
    export class ResolutionPolicy {
        /** @brief Builds common fitting windowed choices plus the exact actual windowed size; fullscreen state never fabricates a remembered window size. */
        public static Windowed(workWidth: number, workHeight: number, currentWidth: number, currentHeight: number,
            fullscreen: number): ResolutionMode[] {
            const work = new ResolutionMode(workWidth, workHeight);
            const current = new ResolutionMode(currentWidth, currentHeight);
            if (fullscreen !== 0 && fullscreen !== 1) { throw new Error('Fullscreen state must be exactly zero or one'); }
            const common = [new ResolutionMode(640,480), new ResolutionMode(800,600), new ResolutionMode(1024,768),
                new ResolutionMode(1280,720), new ResolutionMode(1280,800), new ResolutionMode(1280,1024),
                new ResolutionMode(1366,768), new ResolutionMode(1600,900), new ResolutionMode(1680,1050),
                new ResolutionMode(1920,1080), new ResolutionMode(1920,1200), new ResolutionMode(2560,1080),
                new ResolutionMode(2560,1440), new ResolutionMode(2560,1600), new ResolutionMode(3440,1440), new ResolutionMode(3840,2160)];
            const modes: ResolutionMode[] = [];
            for (let index = 0; index < common.length; ++index) {
                const mode = common[index];
                if (mode.Width <= work.Width && mode.Height <= work.Height) { modes.push(mode); }
            }
            if (fullscreen === 0) { modes.push(current); }
            return ResolutionPolicy.Normalize(modes);
        }
        /** @brief Copies only driver-reported pairs, rejecting malformed or oversized snapshots and never inserting a configured fallback. */
        public static Fullscreen(values: readonly number[]): ResolutionMode[] {
            if (values.length > 131072 || values.length % 2 !== 0) { throw new Error('Fullscreen catalog requires bounded dimension pairs'); }
            const modes: ResolutionMode[] = [];
            for (let index = 0; index < values.length; index += 2) {
                modes.push(new ResolutionMode(values[index], values[index + 1]));
            }
            return ResolutionPolicy.Normalize(modes);
        }
        /** @brief Orders choices by double-precision area, then exact dimensions for deterministic equal-area presentation. */
        private static Compare(left: ResolutionMode, right: ResolutionMode): number {
            const areaDifference = left.Width * left.Height - right.Width * right.Height;
            if (areaDifference !== 0) { return areaDifference; }
            if (left.Width !== right.Width) { return left.Width - right.Width; }
            return left.Height - right.Height;
        }
        /** @brief Sorts fresh policy-owned modes and removes duplicate dimensions without retaining caller-owned arrays. */
        private static Normalize(modes: ResolutionMode[]): ResolutionMode[] {
            modes.sort(ResolutionPolicy.Compare);
            const result: ResolutionMode[] = [];
            for (let index = 0; index < modes.length; ++index) {
                const mode = modes[index];
                const previous = result[result.length - 1];
                if (previous === undefined || previous.Width !== mode.Width || previous.Height !== mode.Height) { result.push(mode); }
            }
            return result;
        }
    }
}
