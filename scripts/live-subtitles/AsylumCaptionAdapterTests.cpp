#include "AsylumCaptionAdapter.h"
#include <HelenHook/RuntimeValueStore.h>
#include <objbase.h>
#include <array>
#include <iostream>
#include <stdexcept>

namespace {
    /** @brief Stops on the first unexpected menu or pixel result, including in Release builds. */
    void Require(bool condition, const char* message) {
        if (!condition) { throw std::runtime_error(message); }
    }

    /** @brief Uses synthetic text and the same numeric slots as the isolated Asylum subtitle pack. */
    void CheckPresentation(const std::wstring& family) {
        using namespace std::chrono_literals;
        helen::RuntimeValueStore values;
        Require(values.RegisterSlot({"subtitle.scale","float32",4}), "scale registration");
        Require(values.RegisterSlot({"caption.enabled","float32",1}), "visibility registration");
        Require(values.RegisterSlot({"caption.names","float32",1}), "name registration");
        Require(values.RegisterSlot({"caption.colors","float32",1}), "color registration");
        Require(values.RegisterSlot({"caption.background","float32",4}), "opacity registration");
        helen::CaptionRenderer renderer(800, 320);
        helen::AsylumCaptionAdapter adapter(values, renderer, family, 32);
        const std::array<helen::CaptionCue, 1> cues{{
            {0ms, 2000ms, L"Teste de legenda.", helen::CaptionSpeaker{L"ANA", 0x66CCFF}}
        }};
        const auto original = adapter.Render(cues, 500ms).value();
        Require(values.SetDouble("caption.colors", 0), "color write");
        const auto mono = adapter.Render(cues, 500ms).value();
        Require(original.Pixels != mono.Pixels, "color toggle ignored");
        for (const auto pixel : mono.Pixels) {
            Require((pixel & 255) == ((pixel >> 16) & 255), "expected white labels");
        }
        Require(values.SetDouble("caption.colors", 1) && values.SetDouble("caption.names", 0), "name write");
        const auto hidden = adapter.Render(cues, 500ms).value();
        auto anonymous = cues;
        anonymous[0].Speaker.reset();
        Require(hidden.Pixels == adapter.Render(anonymous, 500ms).value().Pixels && hidden.Pixels != mono.Pixels, "names still visible");
        for (int level = 0; level <= 4; ++level) {
            Require(values.SetDouble("caption.background", level), "background write");
            const auto frame = adapter.Render(cues, 500ms).value();
            const int alpha = static_cast<int>(frame.Pixels.front() >> 24);
            Require(std::abs(alpha * 4 - 255 * level) <= 4, "background opacity ignored");
        }
        unsigned last = 0;
        for (double scale : std::array<double,6>{1, 1.5, 2, 4, 6, 8}) {
            Require(values.SetDouble("subtitle.scale", scale), "size write");
            const auto frame = adapter.Render(cues, 500ms).value();
            Require(frame.Height > last, "size did not increase");
            last = frame.Height;
        }
        Require(values.SetDouble("caption.enabled", 0) && !adapter.Render(cues, 500ms), "disabled caption visible");
        Require(values.SetDouble("caption.enabled", 1) && !adapter.Render(cues, 2000ms), "expired caption visible");
        Require(values.SetDouble("caption.background", 1.5), "invalid test input");
        bool rejected = false;
        try { (void)adapter.Render(cues, 500ms); }
        catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected, "fractional opacity index accepted");
    }
}

/** @brief Requires an installed font argument so Wine and Windows can exercise the same renderer without font substitution. */
int wmain(int argc, wchar_t** argv) {
    if (argc != 2 || FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) { return 2; }
    int result = 0;
    try {
        CheckPresentation(argv[1]);
        std::cout << "ASYLUM_CAPTION_ADAPTER_PASS sizes=6 opacity=5 names colors visibility\n";
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        result = 1;
    }
    CoUninitialize();
    return result;
}
