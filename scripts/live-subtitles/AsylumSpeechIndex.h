#pragma once

#include "AsylumSubtitleRow.h"
#include <HelenHook/CaptionCatalog.h>
#include <stdexcept>

namespace helen {
    /** @brief Match UE3 rows by original English wording. Only unanimous metadata survives shared wording. */
    class AsylumSpeechIndex final {
    public:
        /** @brief A normalized lookup key and the independent display text for the matching renderer input. */
        using Entries = std::map<std::wstring, std::vector<CaptionCue>, std::less<>>;

        /** @brief Merge all alternatives before adding any visible channel marker, keeping native lookup intact. */
        static Entries Build(const CaptionCatalog::Tracks& events) {
            Entries result;
            for (const auto& [id, lines] : events) {
                if (!id.starts_with(L"wave:") || lines.size() != 1 || lines.front().Start.count() != 0) {
                    throw std::runtime_error("Unsupported Asylum speech event");
                }
                const CaptionCue& cue = lines.front();
                std::wstring wording;
                AsylumSubtitleRow::AppendWords(wording, cue.Text);
                if (wording.empty()) { throw std::runtime_error("Empty Asylum speech event"); }
                const auto inserted = result.try_emplace(wording, lines);
                if (!inserted.second) {
                    CaptionCue& known = inserted.first->second.front();
                    if (known.CatalogEvent != cue.CatalogEvent) { known.CatalogEvent.reset(); }
                    if (known.Speaker && (!cue.Speaker || known.Speaker->Name != cue.Speaker->Name ||
                        known.Speaker->Rgb != cue.Speaker->Rgb)) {
                        known.Speaker.reset();
                    }
                    if (known.Kind != cue.Kind) { known.Kind = CaptionKind::Dialogue; }
                }
            }
            for (auto& entry : result) {
                CaptionCue& cue = entry.second.front();
                if (cue.Kind == CaptionKind::Radio) { cue.Text.insert(0, L"[Radio] "); }
                else if (cue.Kind == CaptionKind::Thought) { cue.Text.insert(0, L"[Thought] "); }
            }
            return result;
        }
    };
}
