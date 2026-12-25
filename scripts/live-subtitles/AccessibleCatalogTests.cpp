#include "AsylumSpeechIndex.h"
#include <iostream>
#include <stdexcept>

/** @brief Verify that display markers cannot alter the native key or leak through a shared phrase. */
static void CheckMixedUses() {
    using namespace helen;
    using namespace std::chrono_literals;
    CaptionCatalog::Tracks events;
    events[L"wave:one"] = {{0ms, 1s, L"Same words", CaptionSpeaker{L"One", 0xffffff}, CaptionKind::Radio}};
    events[L"wave:two"] = {{0ms, 1s, L"Same\nwords", std::nullopt, CaptionKind::Thought}};
    events[L"wave:three"] = {{0ms, 1s, L"Same words", CaptionSpeaker{L"One", 0xffffff}, CaptionKind::Radio}};
    const auto index = AsylumSpeechIndex::Build(events);
    const auto& line = index.at(L"Same words").front();
    if (index.size() != 1 || line.Kind != CaptionKind::Dialogue || line.Speaker || line.Text != L"Same words") {
        throw std::runtime_error("Ambiguous attribution survived a shared key");
    }
}

/** @brief Retain repeated attribution to one event and permanently deny an ID shared by different events. */
static void CheckCatalogIdentity() {
    using namespace helen;
    using namespace std::chrono_literals;
    CaptionCatalog::Tracks events;
    CaptionCue first{0ms, 1s, L"Same words", CaptionSpeaker{L"One", 0xffffff}, CaptionKind::Radio};
    first.CatalogEvent = L"wave:one";
    events[L"wave:one"] = {first};
    const auto unique = AsylumSpeechIndex::Build(events);
    if (unique.at(L"Same words").front().CatalogEvent != first.CatalogEvent) {
        throw std::runtime_error("Unique Asylum event lost its catalog identity");
    }
    events[L"wave:repeat"] = {first};
    const auto repeated = AsylumSpeechIndex::Build(events);
    if (repeated.at(L"Same words").front().CatalogEvent != first.CatalogEvent) {
        throw std::runtime_error("Repeated Asylum event lost its catalog identity");
    }
    CaptionCue other = first;
    other.CatalogEvent = L"wave:two";
    other.Text = L" Same\nwords ";
    events[L"wave:two"] = {other};
    events[L"wave:zrepeat"] = {first};
    const auto ambiguous = AsylumSpeechIndex::Build(events);
    const CaptionCue& display = ambiguous.at(L"Same words").front();
    if (display.CatalogEvent || std::wstring_view(display.CatalogKey()) != L"ambiguous" ||
        !display.Speaker || display.Speaker->Name != L"One" || display.Speaker->Rgb != 0xffffff ||
        display.Kind != CaptionKind::Radio || display.Text != L"[Radio] Same words") {
        throw std::runtime_error("Asylum event collision restored an ID or changed presentation");
    }
}

/** @brief Verify English GOTY assets through the exact native lookup path used by the game. */
int wmain(int argc, wchar_t** argv) {
    if (argc != 2) { return 2; }
    using namespace helen;
    try {
        CheckMixedUses();
        CheckCatalogIdentity();
        const auto movies = CaptionCatalog::ReadTimed(argv[1], "batman-arkham-asylum", "GOTY-PC-576-21-INT", "en");
        const auto waves = CaptionCatalog::ReadTriggered(argv[1], "batman-arkham-asylum", "GOTY-PC-576-21-INT", "en");
        const auto index = AsylumSpeechIndex::Build(waves);
        std::size_t timed = 0;
        for (const auto& entry : movies) {
            for (const auto& line : entry.second) {
                if (line.Speaker) { throw std::runtime_error("Unexpected editorial movie credit"); }
                ++timed;
            }
        }
        if (movies.size() != 26 || timed != 237 || movies.at(L"movie:Cave_B1_MixSyrum").size() != 4 ||
            movies.at(L"movie:Max_S3_sequence").size() != 2 || waves.size() != 3862 || index.size() != 3034) {
            throw std::runtime_error("Unexpected coverage");
        }
        std::size_t named = 0;
        std::size_t radio = 0;
        std::size_t thoughts = 0;
        for (const auto& entry : index) {
            const auto& cue = entry.second.front();
            if (cue.Speaker) { ++named; }
            if (cue.Text.starts_with(L"[Radio] ")) { ++radio; }
            if (cue.Text.starts_with(L"[Thought] ")) { ++thoughts; }
        }
        for (const auto& entry : waves) {
            const auto& original = entry.second.front();
            std::wstring key;
            AsylumSubtitleRow::AppendWords(key, original.Text);
            const auto& display = index.at(key).front();
            if (display.Speaker && (!original.Speaker || original.Speaker->Name != display.Speaker->Name ||
                original.Speaker->Rgb != display.Speaker->Rgb)) { throw std::runtime_error("Ambiguous speaker"); }
            if (display.Kind != CaptionKind::Dialogue && display.Kind != original.Kind) {
                throw std::runtime_error("Ambiguous channel");
            }
            std::wstring expected;
            if (display.Kind == CaptionKind::Radio) { expected = L"[Radio] "; }
            if (display.Kind == CaptionKind::Thought) { expected = L"[Thought] "; }
            std::wstring normalized;
            AsylumSubtitleRow::AppendWords(normalized, display.Text);
            if (normalized != expected + key) { throw std::runtime_error("Display wording changed"); }
        }
        if (named != 1001 || radio != 138 || thoughts != 136) { throw std::runtime_error("Incorrect speech markers"); }
        std::cout << "PASS Asylum native INT, 26 movies, 3862 speech events, 3034 keys, 1001 labels, 138 radio, 136 thoughts\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
