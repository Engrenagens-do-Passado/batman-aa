/// <reference path="../policies/SubtitlePolicy.ts" />

namespace BatmanSubtitles {
    /** @brief Owns the subtitle pack's bounded event policy; native approval independently authorizes all persistence and scalar publication. */
    export class SubtitleEvents {
        /** @brief Validates exact event inputs and returns fresh numeric proposals without IO, native pointers or mutable session state. */
        public static Handle(eventId: number, values: readonly number[]): number[] {
            if (eventId === 23) {
                if (values.length !== 1) {
                    throw new Error('Subtitle change requires one menu state');
                }
                return [BatmanPolicy.SubtitlePolicy.FontSize(values[0]), BatmanPolicy.SubtitlePolicy.Scale(values[0])];
            } else if (eventId === 24) {
                if (values.length !== 2 || (values[0] !== 0 && values[0] !== 1)) {
                    throw new Error('Subtitle initialization requires an explicit saved-value presence and value');
                }
                if (values[0] === 0) {
                    if (values[1] !== 0) {
                        throw new Error('Absent saved subtitle value requires the native zero sentinel');
                    }
                    return [BatmanPolicy.SubtitlePolicy.Scale(3)];
                }
                return [BatmanPolicy.SubtitlePolicy.Scale(BatmanPolicy.SubtitlePolicy.State(values[1]))];
            }
            if (eventId === 41 || eventId === 42 || eventId === 43 || eventId === 44) {
                const maximum = eventId === 44 ? 4 : 1;
                if (values.length !== 1 || !Number.isInteger(values[0]) || values[0] < 0 || values[0] > maximum) {
                    throw new Error('Invalid caption presentation choice');
                }
                return [values[0]];
            }
            throw new Error('Unknown subtitle event');
        }
    }
}
