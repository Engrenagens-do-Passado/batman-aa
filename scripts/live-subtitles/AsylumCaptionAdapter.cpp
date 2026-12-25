#include "AsylumCaptionAdapter.h"
#include <HelenHook/RuntimeValueStore.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <stdexcept>
#include <utility>

namespace {
    /** @brief Rejects missing or corrupt native slots instead of displaying an unconfirmed selection. */
    double ReadChoice(const helen::RuntimeValueStore& values, const std::string& slot, double maximum) {
        const auto choice = values.TryGetDouble(slot);
        if (!choice || !std::isfinite(*choice) || *choice < 0 || *choice > maximum || std::floor(*choice) != *choice) {
            throw std::invalid_argument("Invalid Asylum caption slot: " + slot);
        }
        return *choice;
    }

    /** @brief Converts the six native bitmap scales to readable text sizes relative to the host's XL preset. */
    double FontPixels(const helen::RuntimeValueStore& values, double xlPixels) {
        constexpr std::array<double, 6> scales{1, 1.5, 2, 4, 6, 8};
        constexpr std::array<double, 6> factors{0.625, 0.75, 0.875, 1.0, 1.25, 1.5};
        const auto scale = values.TryGetDouble("subtitle.scale");
        if (!scale) { throw std::invalid_argument("Missing Asylum caption scale"); }
        const auto match = std::find(scales.begin(), scales.end(), *scale);
        if (match == scales.end()) { throw std::invalid_argument("Unknown Asylum caption scale"); }
        return xlPixels * factors[static_cast<std::size_t>(match - scales.begin())];
    }
}

helen::AsylumCaptionAdapter::AsylumCaptionAdapter(const RuntimeValueStore& values, CaptionRenderer& renderer,
    std::wstring fontFamily, double xlPixels)
    : Values(values), Renderer(renderer), FontFamily(std::move(fontFamily)), XlPixels(xlPixels) {
    if (FontFamily.empty() || !std::isfinite(XlPixels) || XlPixels < 1.6 || XlPixels > 16384.0 / 1.5) {
        throw std::invalid_argument("Invalid Asylum caption font metrics");
    }
}

std::optional<helen::CaptionFrame> helen::AsylumCaptionAdapter::Render(
    std::span<const CaptionCue> cues, std::chrono::milliseconds position) const {
    if (ReadChoice(Values, "caption.enabled", 1) == 0) { return std::nullopt; }
    const CaptionStyle style{FontFamily, FontPixels(Values, XlPixels),
        ReadChoice(Values, "caption.background", 4) / 4.0,
        ReadChoice(Values, "caption.colors", 1) == 1,
        ReadChoice(Values, "caption.names", 1) == 1};
    return Renderer.Render(cues, position, style);
}
