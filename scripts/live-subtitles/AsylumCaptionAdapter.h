#pragma once

#include <HelenHook/CaptionRenderer.h>

namespace helen {
    class RuntimeValueStore;

    /** @brief Projects confirmed Asylum menu choices onto the shared renderer on its owning COM thread. */
    class AsylumCaptionAdapter final {
    private:
        /** @brief The subtitle pack owns these registered slots for the entire presentation session. */
        const RuntimeValueStore& Values;
        /** @brief The caller owns a renderer sized to the current safe area. */
        CaptionRenderer& Renderer;
        /** @brief Device-specific font and the reference XL pixel size supplied by the presentation host. */
        const std::wstring FontFamily;
        /** @brief Pixel height of the existing XL menu preset at the current resolution. */
        const double XlPixels;

    public:
        /** @brief Requires a live pack store, a prepared renderer and explicit target font metrics. */
        AsylumCaptionAdapter(const RuntimeValueStore& values, CaptionRenderer& renderer,
            std::wstring fontFamily, double xlPixels);

        /** @brief Hides disabled captions immediately and applies the current committed settings to each visible interval. */
        std::optional<CaptionFrame> Render(std::span<const CaptionCue> cues, std::chrono::milliseconds position) const;
    };
}
