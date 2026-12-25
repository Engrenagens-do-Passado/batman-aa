#include <HelenHook/CaptionCatalog.h>
#include "AsylumSubtitleRow.h"
#include <chrono>
#include <iostream>
#include <stdexcept>
#include <string_view>

/** @brief Simulate UE3 wrapping at a word boundary followed by an empty timing cue. */
static void CheckWrappedText(const std::wstring& text) {
    using Row = helen::AsylumSubtitleRow;
    std::wstring expected;
    Row::AppendWords(expected, text);
    const auto split = expected.find(L' ', expected.size() / 2);
    const std::wstring first = L"  " + expected.substr(0, split) + L"\t";
    const std::wstring second = split == std::wstring::npos ? L"" : L"\r\n " + expected.substr(split);
    const int left = static_cast<int>(first.size() + 1);
    const int right = static_cast<int>(second.size() + 1);
    Row rows[] = {{first.c_str(), left, left, {}}, {second.c_str(), right, right, {}}, {nullptr, 0, 0, {}}};
    std::wstring actual;
    if (!Row::Read(rows, 3, actual) || actual != expected) {
        throw std::runtime_error("Wrapped speech did not round-trip");
    }
}

/** @brief Reject broken strings and counts even when the first row would match a valid shorter line. */
static void CheckInvalidRows() {
    using Row = helen::AsylumSubtitleRow;
    Row rows[] = {{L"OK", 3, 3, {}}, {L"missing terminator", 2, 2, {}}};
    std::wstring text;
    if (Row::Read(nullptr, 1, text) || Row::Read(rows, 0, text) || Row::Read(rows, Row::MaxRows + 1, text) ||
        Row::Read(rows, 2, text)) { throw std::runtime_error("Accepted malformed row group"); }
    const Row invalid[] = {{nullptr, 1, 1, {}}, {nullptr, -1, 0, {}}, {L"ok", 3, 2, {}},
                           {L"a\0b", 4, 4, {}}, {L"", 2050, 2050, {}}, {L" ", 2, 2, {}}};
    for (const auto& row : invalid) {
        if (Row::Read(&row, 1, text)) { throw std::runtime_error("Accepted invalid FString or empty group"); }
    }
}

/** @brief Verify timed and host-driven tracks, attribution and the selected game build in the real playback database. */
int wmain(int argc, wchar_t** argv) {
    if (argc != 2 && (argc != 3 || std::wstring_view(argv[2]) != L"--gameplay")) { return 2; }
    try {
        const auto tracks = helen::CaptionCatalog::ReadTimed(argv[1], "batman-arkham-asylum", "GOTY-PC-576-21-INT", "en");
        std::size_t count = 0;
        for (const auto& entry : tracks) { count += entry.second.size(); }
        if (tracks.size() != 24 || count != 231) { throw std::runtime_error("Movie coverage mismatch"); }
        const auto& lines = tracks.at(L"movie:106_Joker_escapes");
        if (lines.size() != 21 || lines[0].Start.count() != 6000 || lines[0].End.count() != 7400 ||
            lines[1].Start.count() != 6826 || lines[1].End.count() != 17749 ||
            lines[0].Speaker.value().Name != L"Batman" || lines[1].Speaker.value().Name != L"Jim Gordon" ||
            lines[0].Speaker->Rgb == lines[1].Speaker->Rgb || lines[5].Speaker.value().Name != L"Jim Gordon" ||
            lines[3].Speaker.has_value()) { throw std::runtime_error("Authored attribution mismatch"); }
        bool rejected = false;
        try {
            static_cast<void>(helen::CaptionCatalog::ReadTimed(argv[1], "another-title", "GOTY-PC-576-21-INT", "en"));
        } catch (const std::runtime_error&) {
            rejected = true;
        }
        if (!rejected) { throw std::runtime_error("Accepted an unrelated game catalog"); }
        const auto speech = helen::CaptionCatalog::ReadTriggered(argv[1], "batman-arkham-asylum", "GOTY-PC-576-21-INT", "en");
        const auto& intro = tracks.at(L"movie:101_Batmobile_Intro");
        if (intro.size() != 4 || intro.front().Start.count() != 28160 || intro.front().End.count() != 31296 ||
            intro.front().Speaker || intro.back().End.count() != 67422) {
            throw std::runtime_error("Invalid Batmobile opening after reading both clocks");
        }
        if (argc == 3) {
            CheckInvalidRows();
            if (tracks.at(L"movie:110_Harley_intro").front().Speaker.value().Name != L"Harley Quinn" ||
                tracks.at(L"movie:213_Bane_intro").front().Speaker.value().Name != L"Jim Gordon" ||
                tracks.at(L"movie:707_JokerDefeat").back().Speaker.value().Name != L"Batman") {
                throw std::runtime_error("Movie localization key mismatch");
            }
            if (intro[2].Speaker.value().Name != L"Joker" ||
                tracks.at(L"movie:102_Warden_intro").at(1).Speaker.value().Name != L"Warden Sharp") {
                throw std::runtime_error("Opening attribution mismatch");
            }
            if (speech.size() != 3862) { throw std::runtime_error("Speech coverage mismatch"); }
            for (const auto& [id, cues] : speech) {
                if (!id.starts_with(L"wave:") || cues.size() != 1 || cues.front().Start.count() != 0 ||
                    cues.front().End != std::chrono::milliseconds::max()) {
                    throw std::runtime_error("Bad event lifetime or accidental movie inclusion");
                }
                CheckWrappedText(cues.front().Text);
            }
            const auto& frank = speech.at(L"wave:Maps/Max/Max_IntroParty_LOC_INT.upk#17").front();
            const auto& unknown = speech.at(L"wave:Maps/Max/Max_A1_CH1_LOC_INT.upk#45").front();
            const auto& batman = speech.at(L"wave:Maps/Max/Max_A1_CH1_LOC_INT.upk#43").front();
            const auto& joker = speech.at(L"wave:Maps/Max/Max_A1_CH1_LOC_INT.upk#64").front();
            if (frank.Speaker.value().Name != L"Frank Boles" || unknown.Speaker ||
                batman.Speaker.value().Name != L"Batman" || joker.Speaker.value().Name != L"Joker") {
                throw std::runtime_error("Unexpected speech attribution");
            }
            std::cout << "3862 host-driven speech events and known/unknown identities passed.\n";
        } else if (!speech.empty()) {
            throw std::runtime_error("Unexpected gameplay events in film-only catalog");
        }
        std::cout << "24 movies, 231 timed lines, reviewed speakers and game binding passed.\n";
        return 0;
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
