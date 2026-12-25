#include "PreparedLivePack.h"
#include "AsylumCaptionAdapter.h"
#include <objbase.h>
#include <HelenHook/PackRepository.h>
#include <HelenHook/ActivePackSetBuilder.h>
#include <HelenHook/FileWriteRouteResolver.h>
#include <HelenHook/RuntimeLayout.h>
#include <HelenHook/RuntimeValueStore.h>
#include <array>
#include <cstring>
#include <iostream>
#include <stdexcept>

namespace {
/** @brief Loads the real staged Batman declarations with fixture-owned Documents and exercises their restricted worker, not game memory. */
class LiveSubtitlePackTests final {
public:
    /** @brief Dispatches a real numeric menu record, requiring the native result tag before decoding its number. */
    static double Call(helen::script::PreparedLivePack& session, std::string_view name, std::span<const double> inputs) {
        std::array<std::byte, 16> argument{};
        std::array<std::byte, 16> result{};
        if (inputs.size() > 1) { throw std::invalid_argument("Fixture supports at most one menu argument"); }
        if (!inputs.empty()) {
            argument[0] = std::byte{3};
            std::memcpy(argument.data() + 8, inputs.data(), sizeof(double));
        }
        const std::span<const std::byte> records = inputs.empty() ? std::span<const std::byte>{} : argument;
        if (!session.TryDispatchMenu(name, records, static_cast<unsigned>(inputs.size()), result) || result[0] != std::byte{3}) {
            throw std::runtime_error("Staged subtitle callback did not return a numeric result");
        }
        double value;
        std::memcpy(&value, result.data() + 4, sizeof(double));
        return value;
    }

    /** @brief Uses the installed profile and waits for the actual worker before checking the read-only menu result. */
    static void Change(helen::script::PreparedLivePack& session, const std::string& field, double index) {
        const std::array<double, 1> input{index};
        const HANDLE signals[]{session.CompletionEvent(), session.StopEvent()};
        if (Call(session, "Helen_Caption" + field + "Change", input) != 0 ||
            WaitForMultipleObjects(2, signals, FALSE, 5000) != WAIT_OBJECT_0 ||
            Call(session, "Helen_SubtitleStatus", {}) != 2 ||
            Call(session, "Helen_Caption" + field + "Read", {}) != index) {
            throw std::runtime_error("Accessibility change failed: " + field + " " + std::string(session.FailureMessage()));
        }
    }

    /** @brief Confirms that the same store written through the restricted worker changes the pixels of an authored cue. */
    static void CheckAccessibility(helen::script::PreparedLivePack& session, const helen::RuntimeValueStore& values) {
        using namespace std::chrono_literals;
        helen::CaptionRenderer renderer(800, 320);
        helen::AsylumCaptionAdapter adapter(values, renderer, L"Segoe UI", 32);
        const std::array<helen::CaptionCue, 1> cues{{
            {0ms, 1000ms, L"Test.", helen::CaptionSpeaker{L"ANA", 0x66CCFF}}
        }};
        const auto original = adapter.Render(cues, 500ms).value();
        Change(session, "Colors", 0);
        const auto mono = adapter.Render(cues, 500ms).value();
        Change(session, "Names", 0);
        const auto hidden = adapter.Render(cues, 500ms).value();
        Change(session, "Background", 0);
        const auto clear = adapter.Render(cues, 500ms).value();
        Change(session, "Enabled", 0);
        if (original.Pixels == mono.Pixels || mono.Pixels == hidden.Pixels ||
            clear.Pixels.front() != 0 || adapter.Render(cues, 500ms)) {
            throw std::runtime_error("Confirmed accessibility settings did not affect caption pixels");
        }
    }

    /** @brief Verifies actual pack admission and all six persistent changes without relocating or executing Batman machine code. */
    static void Run(const std::filesystem::path& root, bool includeSkipVideos) {
        helen::RuntimeLayout layout;
        layout.GameRoot = root / "game";
        layout.HelenRoot = layout.GameRoot / "helengamehook";
        layout.PacksDirectory = layout.HelenRoot / "packs";
        layout.ConfigDirectory = layout.HelenRoot / "config";
        const helen::PackRepository repository;
        const std::string fingerprint = "4dac1f5e2ac6710b7378fdce74601f616f4753e3756cb5fda63c7519cc2eb028";
        if (repository.LoadPackSetForExecutable(layout.PacksDirectory, "ShippingPC-BmGame.exe", 38758729, fingerprint, {"batman-aa-live-subtitles"})) {
            throw std::runtime_error("Staged pack accepted an unsupported executable size");
        }
        std::vector<std::string> enabled{"batman-aa-live-subtitles"};
        if (includeSkipVideos) { enabled.push_back("batman-aa-skip-videos"); }
        const auto loaded = repository.LoadPackSetForExecutable(layout.PacksDirectory, "ShippingPC-BmGame.exe", 38758728, fingerprint, enabled);
        helen::ActivePackSet packs;
        std::string failure;
        if (!loaded || !helen::ActivePackSetBuilder().TryBuild(*loaded, packs, failure) || packs.LoadedPacks.size() != enabled.size()) {
            throw std::runtime_error("Staged subtitle pack failed native loading: " + failure);
        }
        if (packs.Hooks.size() != 2 || packs.RuntimeSlots.size() != 5 || !packs.FileWriteRoutes.empty()) {
            throw std::runtime_error("Staged subtitle resource ownership changed");
        }
        const std::vector<std::string> movies{
            "bmgame/movies/baa_logo_run_v5_h264.bik", "bmgame/movies/legal.bik", "bmgame/movies/legalus.bik",
            "bmgame/movies/nvidia.bik", "bmgame/movies/utlogo.bik"};
        if ((includeSkipVideos && packs.MissingPaths != movies) || (!includeSkipVideos && !packs.MissingPaths.empty()) ||
            packs.LiveScriptIds != std::vector<std::string>{"batman.subtitle.live"} || !packs.Commands.empty() ||
            !packs.StateObservers.empty() || !packs.StartupScriptIds.empty()) {
            throw std::runtime_error("Pack composition changed movie visibility or introduced another script/legacy owner");
        }
        helen::RuntimeValueStore values;
        for (const auto& slot : packs.RuntimeSlots) {
            if (!values.RegisterSlot(slot)) { throw std::runtime_error("Staged slot registration failed"); }
        }
        const helen::FileWriteRouteResolver resolver(layout.GameRoot, root / "documents");
        const std::filesystem::path config = root / "documents/Square Enix/Batman Arkham Asylum GOTY/BmGame/Config";
        const std::filesystem::path selected = config / "BmEngine.ini";
        const std::string original = helen::SessionIniOverlay::ReadBytes(selected);
        const std::string untouched = helen::SessionIniOverlay::ReadBytes(config / "BmGame.ini");
        helen::FileWriteRoutingService routing(root / "cache", layout.GameRoot);
        DWORD error = 0;
        if (!routing.Initialize({}, error)) { throw std::runtime_error("Fixture routing initialization failed"); }
        auto session = helen::script::PreparedLivePack::Create(layout, packs.LoadedPacks[0], values, resolver, &routing);
        session->Start();
        if (Call(*session, "Helen_SubtitleRead", {}) != 2 || helen::SessionIniOverlay::ReadBytes(selected) != original) {
            throw std::runtime_error("Saved font initialization was not immediate or rewrote the INI");
        }
        std::uint64_t ticket = 999;
        if (session->TrySubmit("subtitle.initialize", std::array<double, 2>{1, 10}, ticket) != helen::script::NativeSubmitStatus::Invalid || ticket != 999) {
            throw std::runtime_error("Initialization event was exposed as an ordinary write");
        }
        const std::array<double, 6> scales{1, 1.5, 2, 4, 6, 8};
        const std::array<std::string, 6> expected{
            "[Engine.HUD]\r\nConsoleFontSize=5\r\nOther=keep", "[Engine.HUD]\r\nConsoleFontSize=6\r\nOther=keep",
            "[Engine.HUD]\r\nConsoleFontSize=7\r\nOther=keep", "[Engine.HUD]\r\nConsoleFontSize=8\r\nOther=keep",
            "[Engine.HUD]\r\nConsoleFontSize=9\r\nOther=keep", "[Engine.HUD]\r\nConsoleFontSize=10\r\nOther=keep"};
        for (std::size_t index = 0; index < scales.size(); ++index) {
            const std::array<double, 1> input{static_cast<double>(index)};
            if (Call(*session, "Helen_SubtitleChange", input) != 0) { throw std::runtime_error("Staged subtitle change was not admitted"); }
            const HANDLE signals[]{session->CompletionEvent(), session->StopEvent()};
            if (WaitForMultipleObjects(2, signals, FALSE, 5000) != WAIT_OBJECT_0 || Call(*session, "Helen_SubtitleStatus", {}) != 2) {
                throw std::runtime_error("Staged subtitle completion failed: " + std::string(session->FailureMessage()));
            }
            if (Call(*session, "Helen_SubtitleRead", {}) != scales[index] || values.TryGetDouble("subtitle.scale") != scales[index] ||
                helen::SessionIniOverlay::ReadBytes(selected) != expected[index] ||
                helen::SessionIniOverlay::ReadBytes(config / "BmGame.ini") != untouched ||
                std::filesystem::exists(selected.wstring() + L".helenhook-recovery.json")) {
                throw std::runtime_error("Staged subtitle change lost persistence, scalar publication, key isolation or cleanup");
            }
        }
        CheckAccessibility(*session, values);
        if (Call(*session, "Helen_SubtitleClose", {}) != 3) { throw std::runtime_error("Staged context close failed"); }
        session->Stop();
    }
};
}

/** @brief Runs only against an externally prepared fixture with installed temporary worker approval and console-only failure output. */
int wmain(int argc, wchar_t** argv) {
    SetErrorMode(0x8003);
    try {
        if (argc != 2 && (argc != 3 || std::wstring_view(argv[2]) != L"--with-skip")) { throw std::invalid_argument("Supply the prepared fixture root and optional --with-skip"); }
        if (FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) { throw std::runtime_error("COM initialization failed"); }
        try { LiveSubtitlePackTests::Run(std::filesystem::absolute(argv[1]), argc == 3); }
        catch (...) { CoUninitialize(); throw; }
        CoUninitialize();
        std::cout << "BATMAN_STAGED_LIVE_PACK_PASS\n";
        return 0;
    } catch (const std::exception& error) { std::cerr << error.what() << '\n'; return 1; }
}
