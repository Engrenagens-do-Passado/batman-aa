#pragma once
#include <array>
#include <cstddef>
#include <span>
#include <string>
#include <string_view>

namespace helen {
    /** @brief Read-only GOTY x86 subtitle cue. UE3 owns the string and all metadata for one display pass. */
    struct AsylumSubtitleRow final {
        /** @brief Bound the amount of text copied inside the display callback, including unusually narrow views. */
        static constexpr std::size_t MaxCharacters = 2048;
        /** @brief Maximum number of native rows in a single supported dialogue group, including timing markers. */
        static constexpr int MaxRows = 32;
        /** @brief UTF-16 FString allocation, possibly absent for the empty end marker. */
        const wchar_t* Text;
        /** @brief Occupied code units including the terminator for nonempty strings. */
        int Count;
        /** @brief Allocated code units, never used for reading beyond Count. */
        int Capacity;
        /** @brief Remaining game timing and layout data, ignored when rebuilding the displayed wording. */
        std::array<std::byte, 16> Metadata;

        /** @brief Treat layout whitespace equally on both sides while preserving punctuation, case and accents. */
        static void AppendWords(std::wstring& result, std::wstring_view part) {
            constexpr std::wstring_view separators = L" \r\n\t";
            std::size_t first = part.find_first_not_of(separators);
            while (first != std::wstring_view::npos) {
                const auto last = part.find_first_of(separators, first);
                if (!result.empty()) { result.push_back(L' '); }
                result.append(part.substr(first, last - first));
                if (last == std::wstring_view::npos) { break; }
                first = part.find_first_not_of(separators, last);
            }
        }

        /** @brief Join the entire selected group in reading order. Never match a surviving prefix of a malformed group. */
        static bool Read(const AsylumSubtitleRow* rows, int count, std::wstring& result) {
            result.clear();
            if (!rows || count <= 0 || count > MaxRows) { return false; }
            std::size_t remaining = MaxCharacters;
            for (const auto& row : std::span(rows, static_cast<std::size_t>(count))) {
                if (row.Count < 0 || row.Count > row.Capacity) { return false; }
                if (row.Count == 0) { continue; }
                const auto length = static_cast<std::size_t>(row.Count - 1);
                if (!row.Text || length > remaining || row.Text[length] != L'\0') { return false; }
                const std::wstring_view part(row.Text, length);
                if (part.find(L'\0') != std::wstring_view::npos) { return false; }
                AppendWords(result, part);
                remaining -= length;
            }
            return !result.empty() && result.size() <= MaxCharacters;
        }
    };
}
