#include "AsylumMovieCaptions.h"
#include "AsylumCaptionAdapter.h"
#include "AsylumSpeechIndex.h"
#include <HelenHook/D3d9CaptionPanel.h>
#include <HelenHook/Log.h>
#include <HelenHook/RuntimeValueStore.h>
#include <wrl/client.h>
#include <cmath>
#include <cstring>
#include <fstream>
#include <system_error>

helen::AsylumMovieCaptions::AsylumMovieCaptions(const std::filesystem::path& database,
    const std::filesystem::path& movies, const RuntimeValueStore& values)
    : Tracks(CaptionCatalog::ReadTimed(database, "batman-arkham-asylum", "GOTY-PC-576-21-INT", "en")),
      Values(values) {
    const auto events = CaptionCatalog::ReadTriggered(database, "batman-arkham-asylum", "GOTY-PC-576-21-INT", "en");
    Speech = AsylumSpeechIndex::Build(events);
    std::size_t named = 0;
    std::size_t radio = 0;
    std::size_t thoughts = 0;
    for (const auto& entry : Speech) {
        const CaptionCue& cue = entry.second.front();
        if (cue.Speaker) { ++named; }
        if (cue.Kind == CaptionKind::Radio) { ++radio; }
        else if (cue.Kind == CaptionKind::Thought) { ++thoughts; }
    }
    Logf(L"[captions] speech events=%zu distinct=%zu named=%zu radio=%zu thoughts=%zu",
        events.size(), Speech.size(), named, radio, thoughts);
    for (const auto& file : std::filesystem::recursive_directory_iterator(movies)) {
        if (!file.is_regular_file() || _wcsicmp(file.path().extension().c_str(), L".bik") != 0) { continue; }
        std::array<unsigned, 9> header{};
        std::ifstream input(file.path(), std::ios::binary);
        if (!input.read(reinterpret_cast<char*>(header.data()), sizeof(header)) ||
            (header[0] & 0xffffff) != 0x4b4942 || !header[2] || !header[7] || !header[8]) {
            throw std::runtime_error("Invalid Bink v1 header");
        }
        const Signature key{header[2], header[5], header[6], header[7], header[8]};
        const auto track = Tracks.find(L"movie:" + file.path().stem().wstring());
        const auto result = Movies.emplace(key, track == Tracks.end() ? nullptr : &*track);
        if (!result.second) { result.first->second = nullptr; }
    }
    unsigned matched = 0;
    for (const auto& movie : Movies) { if (movie.second) { ++matched; } }
    if (matched != Tracks.size() || matched == 0) { throw std::runtime_error("Unresolved movie caption tracks"); }
    Logf(L"[captions] catalog loaded timed=%zu matched=%u", Tracks.size(), matched);
}

void helen::AsylumMovieCaptions::AppendReplacedTimings(std::vector<std::string>& hidden) const {
    for (const auto& movie : Movies) {
        if (!movie.second) { continue; }
        const std::wstring& event = movie.second->first;
        const std::filesystem::path stem(event.substr(6));
        hidden.push_back("BmGame/Movies/" + stem.string() + ".txt");
    }
}

helen::AsylumMovieCaptions::~AsylumMovieCaptions() {
    CloseHook.Remove();
    FrameHook.Remove();
    if (Session == this) { Session = nullptr; }
}

void helen::AsylumMovieCaptions::Install() {
    const auto module = QueryMainModule();
    if (!module || Session) { throw std::runtime_error("Movie session unavailable"); }
    Session = this;
    if (!FrameHook.Install(*module, "binkw32.dll", "_BinkDoFrame@4", reinterpret_cast<void*>(&Decode)) ||
        !CloseHook.Install(*module, "binkw32.dll", "_BinkClose@4", reinterpret_cast<void*>(&Close))) {
        throw std::runtime_error("Cannot subscribe to Asylum movie playback");
    }
}

int WINAPI helen::AsylumMovieCaptions::Decode(void* handle) noexcept {
    auto& owner = *Session;
    const int result = owner.FrameHook.Original<decltype(&Decode)>()(handle);
    if (!handle) { return result; }
    // Bink v1 exposes width, height, frames, frame number, last frame, rate and rate divisor.
    std::array<unsigned, 7> info{};
    std::memcpy(info.data(), handle, sizeof(info));
    const Signature key{info[2], info[0], info[1], info[5], info[6]};
    std::lock_guard guard(owner.Gate);
    if (handle != owner.Playing) {
        const auto found = owner.Movies.find(key);
        // Animated textures have their own simultaneous decoders, including during combat.
        if (found == owner.Movies.end() || !found->second) { return result; }
        owner.Playing = handle;
        owner.Track = found->second;
        owner.ActiveSpeech = nullptr;
        owner.SelectedSpeech = nullptr;
        owner.Visible.clear();
        owner.Panel.reset();
        owner.Failed = false;
        Logf(L"[captions] movie %ls frames=%u size=%ux%u rate=%u/%u",
            owner.Track->first.c_str(), key[0], key[1], key[2], key[3], key[4]);
    }
    if (owner.Track && info[3] > 0 && info[3] <= info[2]) {
        owner.Position = std::chrono::milliseconds(static_cast<long long>(
            std::floor((info[3] - 1) * 1000.0 * info[6] / info[5])));
    }
    return result;
}

void WINAPI helen::AsylumMovieCaptions::Close(void* handle) noexcept {
    auto& owner = *Session;
    {
        std::lock_guard guard(owner.Gate);
        if (owner.Playing == handle) {
            owner.Playing = nullptr;
            owner.Track = nullptr;
            owner.Panel.reset();
            owner.Visible.clear();
        }
    }
    owner.CloseHook.Original<decltype(&Close)>()(handle);
}

int helen::AsylumMovieCaptions::SelectSpeech(const AsylumSubtitleRow* rows, int count) noexcept {
    static_assert(sizeof(AsylumSubtitleRow) == 28, "Asylum GOTY uses the 32-bit UE3 cue layout");
    if (!Session || count <= 0) { return count; }
    auto& owner = *Session;
    std::lock_guard guard(owner.Gate);
    if (owner.Playing || owner.Failed || owner.Speech.empty()) { return count; }
    try {
        std::wstring wording;
        const bool valid = AsylumSubtitleRow::Read(rows, count, wording);
        const auto line = valid ? owner.Speech.find(wording) : owner.Speech.end();
        if (line == owner.Speech.end()) {
            if (!owner.ReportedMiss) {
                Logf(L"[captions] native speech retained rows=%d length=%zu valid=%d", count, wording.size(), valid);
                owner.ReportedMiss = true;
            }
            return count;
        }
        owner.ReportedMiss = false;
        owner.SelectedSpeech = &line->second;
        owner.SelectedRows = count;
        return 0;
    } catch (const std::exception& error) {
        Logf(L"[captions] speech lookup failed: %hs", error.what());
        return count;
    }
}

void helen::AsylumMovieCaptions::EndSpeechPass() noexcept {
    if (!Session) { return; }
    auto& owner = *Session;
    std::lock_guard guard(owner.Gate);
    owner.ActiveSpeech = owner.SelectedSpeech;
    owner.SelectedSpeech = nullptr;
    if (owner.ActiveSpeech) { owner.LastSubmission = std::chrono::steady_clock::now(); }
}

/** @brief Inspect the selected native subtitle array before UE3 iterates its rows from bottom to top. */
extern "C" __declspec(dllexport) int __cdecl HelenAsylumSpeechRows(const helen::AsylumSubtitleRow* rows, int count) noexcept {
    return helen::AsylumMovieCaptions::SelectSpeech(rows, count);
}

/** @brief Complete every engine subtitle pass, including silence, without waiting for a D3D presentation. */
extern "C" __declspec(dllexport) void __cdecl HelenAsylumSpeechEnd() noexcept {
    helen::AsylumMovieCaptions::EndSpeechPass();
}

void helen::AsylumMovieCaptions::Refresh(unsigned width, unsigned height, std::span<const CaptionCue> lines) {
    std::vector<const CaptionCue*> current;
    for (const CaptionCue& cue : lines) {
        if (cue.Start <= Position && Position < cue.End) { current.push_back(&cue); }
    }
    const std::array<double, 7> style{static_cast<double>(width), static_cast<double>(height),
        Values.TryGetDouble("caption.enabled").value(), Values.TryGetDouble("subtitle.scale").value(),
        Values.TryGetDouble("caption.names").value(), Values.TryGetDouble("caption.colors").value(),
        Values.TryGetDouble("caption.background").value()};
    if (current == Visible && style == Style) { return; }
    Visible = std::move(current);
    Style = style;
    Panel.reset();
    if (Visible.empty()) { return; }
    const HRESULT com = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    if (FAILED(com) && com != RPC_E_CHANGED_MODE) { throw std::system_error(com, std::system_category()); }
    try {
        CaptionRenderer renderer(width * 4 / 5, height * 3 / 5);
#if defined(HELEN_PROTON_WORKER)
        AsylumCaptionAdapter adapter(Values, renderer, L"Liberation Sans", height / 18.0);
#else
        AsylumCaptionAdapter adapter(Values, renderer, L"Segoe UI", height / 18.0);
#endif
        Panel = adapter.Render(lines, Position);
    } catch (...) {
        if (SUCCEEDED(com)) { CoUninitialize(); }
        throw;
    }
    if (SUCCEEDED(com)) { CoUninitialize(); }
    if (Track) {
        Logf(L"[captions] %ls time=%lld lines=%zu visible=%d", Track->first.c_str(), Position.count(),
            Visible.size(), Panel.has_value());
    } else {
        const auto& cue = lines.front();
        Logf(L"[captions] speech rows=%d length=%zu speaker=%ls visible=%d catalog=%ls",
            SelectedRows, cue.Text.size(), cue.Speaker ? cue.Speaker->Name.c_str() : L"(unknown)", Panel.has_value(),
            cue.CatalogKey());
    }
}

void helen::AsylumMovieCaptions::Draw(IDirect3DDevice9& device, std::span<const CaptionCue> lines) {
    Microsoft::WRL::ComPtr<IDirect3DSurface9> back;
    D3DSURFACE_DESC desc{};
    if (FAILED(device.GetBackBuffer(0, 0, D3DBACKBUFFER_TYPE_MONO, &back)) || FAILED(back->GetDesc(&desc))) {
        throw std::runtime_error("Game back buffer unavailable");
    }
    Refresh(desc.Width, desc.Height, lines);
    if (!Panel) { return; }
    const HRESULT result = D3d9CaptionPanel::Draw(device, *Panel, desc.Width, desc.Height);
    if (FAILED(result)) { throw std::system_error(static_cast<int>(result), std::system_category(), "D3D9 panel"); }
}

void helen::AsylumMovieCaptions::Present(IDirect3DDevice9& device) noexcept {
    auto& owner = *Session;
    std::lock_guard guard(owner.Gate);
    if (owner.Failed) { return; }
    // During pause or map unload the subtitle manager can stop running entirely.
    constexpr auto submissionGap = std::chrono::milliseconds(250);
    if (owner.ActiveSpeech && std::chrono::steady_clock::now() - owner.LastSubmission > submissionGap) {
        owner.ActiveSpeech = nullptr;
    }
    if (!owner.Track && !owner.ActiveSpeech) {
        if (!owner.Visible.empty()) {
            owner.Panel.reset();
            owner.Visible.clear();
            Log(L"[captions] speech cleared");
        }
        return;
    }
    try {
        if (!owner.Track) { owner.Position = std::chrono::milliseconds::zero(); }
        owner.Draw(device, owner.Track ? owner.Track->second : *owner.ActiveSpeech);
    } catch (const std::exception& error) {
        owner.Failed = true;
        Logf(L"[captions] paint failed: %hs", error.what());
    }
}
