#pragma once
#include <HelenHook/CaptionCatalog.h>
#include <HelenHook/CaptionFrame.h>
#include <HelenHook/IatHook.h>
#include <array>
#include <d3d9.h>
#include <mutex>
#include <span>

namespace helen {
    class RuntimeValueStore;
    struct AsylumSubtitleRow;

    /** @brief Synchronize Bink clips and live Asylum dialogue with a single caption panel and menu. */
    class AsylumMovieCaptions final {
        /** @brief Address of the initialized game session used by the native movie callbacks. */
        static inline AsylumMovieCaptions* Session{};
        /** @brief Frame count, pixel size and exact rational playback rate from the installed Bink header. */
        using Signature = std::array<unsigned, 5>;
        /** @brief Immutable tracks, owned before the game starts any decoder. */
        CaptionCatalog::Tracks Tracks;
        /** @brief Immutable lookup by complete HUD wording. Ambiguous identities have no displayed speaker. */
        std::map<std::wstring, std::vector<CaptionCue>, std::less<>> Speech;
        /** @brief Borrowed until the game replaces or stops submitting this line. */
        const std::vector<CaptionCue>* ActiveSpeech{};
        /** @brief Timestamp of the last text submission on the game thread, independent of the render queue. */
        std::chrono::steady_clock::time_point LastSubmission{};
        /** @brief Selected speech awaiting the end of the current UE3 display pass. */
        const std::vector<CaptionCue>* SelectedSpeech{};
        /** @brief Number of UE3 records in the selected group, including empty timing records. */
        int SelectedRows{};
        /** @brief Suppresses repetitive logging during a continuous run of unrecognized groups. */
        bool ReportedMiss{};
        /** @brief Maps a unique video signature to a track, with null for excluded or ambiguous files. */
        std::map<Signature, const CaptionCatalog::Tracks::value_type*> Movies;
        /** @brief Borrowed menu preferences, published by the approved live pack. */
        const RuntimeValueStore& Values;
        /** @brief Serializes changes between movie decoding, shutdown and graphics presentation. */
        std::mutex Gate;
        /** @brief Identity only, never dereferenced after the decoder callback returns. */
        void* Playing{};
        /** @brief Selected track or null when the current video has no associated text. */
        const CaptionCatalog::Tracks::value_type* Track{};
        /** @brief Movie time at the last decoded frame in milliseconds. */
        std::chrono::milliseconds Position{};
        /** @brief Cached CPU pixels, independent of D3D9 reset and device lifetime. */
        std::optional<CaptionFrame> Panel;
        /** @brief All active cues for the last rasterization, including overlapping lines. */
        std::vector<const CaptionCue*> Visible;
        /** @brief Menu choices and target dimensions that produced the cached panel. */
        std::array<double, 7> Style{};
        /** @brief Report a rendering failure once for the current clip. */
        bool Failed{};
        /** @brief Installed only after catalog loading and video indexing succeed. */
        IatHook FrameHook;
        /** @brief Clear the active caption before the native movie handle disappears. */
        IatHook CloseHook;

        /** @brief Observe the Bink v1 frame number while the decoder owns the live handle. */
        static int WINAPI Decode(void* handle) noexcept;
        /** @brief Invalidate captions on skip and normal playback completion. */
        static void WINAPI Close(void* handle) noexcept;
        /** @brief Render active cues on the presentation thread with balanced COM lifetime. */
        void Refresh(unsigned width, unsigned height, std::span<const CaptionCue> lines);
        /** @brief Composite the cached panel and report a device error to the caller. */
        void Draw(IDirect3DDevice9& device, std::span<const CaptionCue> lines);

    public:
        /** @brief Load a matching read-only catalog and verify movie signatures before installing callbacks. */
        AsylumMovieCaptions(const std::filesystem::path& database, const std::filesystem::path& movies,
            const RuntimeValueStore& values);
        /** @brief Restore movie callbacks before releasing immutable caption data. */
        ~AsylumMovieCaptions();
        /** @brief Publish the fully initialized movie session during game bootstrap. */
        void Install();
        /** @brief Reserve the native timing files only for movie tracks that this catalog actually binds. */
        void AppendReplacedTimings(std::vector<std::string>& hidden) const;
        /** @brief Return how many native rows remain to draw after inspecting the selected group in reading order. */
        static int SelectSpeech(const AsylumSubtitleRow* rows, int count) noexcept;
        /** @brief Publish the selection or clear it on an empty UE3 display pass, independently of DXVK frame pacing. */
        static void EndSpeechPass() noexcept;
        /** @brief Keep exceptions away from the game's presentation boundary and log errors. */
        static void Present(IDirect3DDevice9& device) noexcept;
    };
}
