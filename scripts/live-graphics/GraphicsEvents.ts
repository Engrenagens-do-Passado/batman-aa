/// <reference path="../policies/GraphicsEdit.ts" />
/// <reference path="../policies/GraphicsPolicy.ts" />

namespace BatmanGraphics {
    /** @brief Converts a complete native-captured baseline and menu draft into numeric intentions; grants no file or engine authority. */
    export class GraphicsEvents {
        /** @brief Validates event 31 and produces a fresh mask/encoded-settings/DetailMode proposal; never reports native application success. */
        public static Handle(eventId: number, values: readonly number[]): number[] {
            if (eventId !== 31) { throw new Error('Unknown graphics event'); }
            if (values.length !== 30) { throw new Error('Graphics apply requires a supported mask, complete baseline/draft and actual detail mode'); }
            const actualDetailMode = values[29];
            if (!Number.isInteger(actualDetailMode) || actualDetailMode < 0 || actualDetailMode > 2) { throw new Error('Actual detail mode is invalid'); }
            const baseline = values.slice(1, 15);
            const draft = values.slice(15, 29);
            const edits = BatmanPolicy.GraphicsPolicy.Plan(baseline, draft, values[0]);
            let changedMask = 0;
            for (const edit of edits) { changedMask |= 1 << edit.Field; }
            const effectsChanged = edits.some(edit => edit.Field >= 3 && edit.Field <= 9);
            const detailMode = effectsChanged ? BatmanPolicy.GraphicsPolicy.DetailMode(draft) : actualDetailMode;
            if (detailMode !== actualDetailMode) { changedMask |= 1 << 14; }
            const result = [changedMask];
            for (let field = 0; field < 14; ++field) {
                result.push(BatmanPolicy.GraphicsPolicy.Encode(field, draft[field]));
            }
            result.push(detailMode);
            return result;
        }
    }
}
