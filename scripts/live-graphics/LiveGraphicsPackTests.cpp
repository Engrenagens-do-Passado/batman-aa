#include "GraphicsRecipeAssets.h"
#include "LiveScriptProfile.h"
#include "ScriptAssetReader.h"
#include <HelenHook/ActivePackSetBuilder.h>
#include <HelenHook/PackRepository.h>
#include <Windows.h>
#include <iostream>
#include <stdexcept>

/** @brief Loads an unchanged staged graphics candidate through production parsers without approving workers, resolving engine addresses or writing game files. */
int wmain(int argc, wchar_t** argv) {
    SetErrorMode(0x8003);
    try {
        if (argc != 2 && (argc != 3 || std::wstring_view(argv[2]) != L"--combined")) { throw std::invalid_argument("Supply the staged helengamehook directory and optional --combined"); }
        const bool combined = argc == 3;
        const std::filesystem::path root = std::filesystem::absolute(argv[1]).lexically_normal();
        const helen::PackRepository repository;
        std::vector<std::string> enabled{"batman-aa-live-graphics"};
        std::vector<std::string> profiles{"batman.graphics.live"};
        if (combined) {
            enabled.push_back("batman-aa-live-subtitles");
            enabled.push_back("batman-aa-skip-videos");
            profiles.push_back("batman.subtitle.live");
        }
        const std::string fingerprint = "4dac1f5e2ac6710b7378fdce74601f616f4753e3756cb5fda63c7519cc2eb028";
        if (repository.LoadPackSetForExecutable(root / "packs", "ShippingPC-BmGame.exe", 38758729, fingerprint, enabled) ||
            repository.LoadPackSetForExecutable(root / "packs", "ShippingPC-BmGame.exe", 38758728, std::string(64, '0'), enabled)) {
            throw std::runtime_error("Graphics pack accepted an unsupported executable identity");
        }
        const auto loaded = repository.LoadPackSetForExecutable(root / "packs", "ShippingPC-BmGame.exe", 38758728, fingerprint, enabled);
        helen::ActivePackSet active;
        std::string failure;
        if (!loaded || !helen::ActivePackSetBuilder().TryBuild(*loaded, active, failure)) {
            throw std::runtime_error("Graphics pack native loading failed: " + failure);
        }
        if (active.LoadedPacks.size() != enabled.size() || active.Hooks.size() != (combined ? 2u : 1u) || active.VirtualFiles.size() != (combined ? 2u : 1u) ||
            active.FileWriteRoutes.size() != 1 || active.LiveScriptIds != profiles ||
            !active.StartupCommandIds.empty() || !active.StartupScriptIds.empty() || !active.Commands.empty() ||
            active.RuntimeSlots.size() != (combined ? 1u : 0u) || !active.StateObservers.empty() || active.TextureReplacements.size() != (combined ? 1u : 0u)) {
            throw std::runtime_error("Graphics pack owns unexpected resources or legacy startup behavior");
        }
        const std::vector<std::string> movies = combined ? std::vector<std::string>{
            "bmgame/movies/baa_logo_run_v5_h264.bik", "bmgame/movies/legal.bik", "bmgame/movies/legalus.bik",
            "bmgame/movies/nvidia.bik", "bmgame/movies/utlogo.bik"} : std::vector<std::string>{};
        if (active.MissingPaths != movies) { throw std::runtime_error("Combined movie visibility changed"); }
        const auto& pack = active.LoadedPacks[0];
        if (!pack.Build.EnableD3d9TextureReplacementHooks || !active.EnableD3d9TextureReplacementHooks) {
            throw std::runtime_error("Graphics must independently enable its required D3D9 presentation hook owner");
        }
        const auto& route = active.FileWriteRoutes[0];
        if (!active.RequiresFileWriteService() || !pack.Build.PersistentIniSettings.empty() || route.Id != "graphics-session" ||
            route.Root != "documents" || route.Path.generic_string() != "Square Enix/Batman Arkham Asylum GOTY/BmGame/Config/BmEngine.ini" ||
            route.WritePolicy != helen::FileWritePolicy::Redirect || route.ReadPolicy != helen::FileReadPolicy::Redirected) {
            throw std::runtime_error("Graphics route does not retain session-only own-pack authority");
        }
        if (!active.ExternalInterface || active.ExternalInterface->Id != "batman.menu" ||
            active.Hooks[0].Definition.Id != "batman.menu.shared" || !active.Hooks[0].SharedBlob ||
            active.Hooks[0].SharedBlob->size() != 10 || active.VirtualFiles[0].PackId != enabled[0] ||
            active.VirtualFiles[0].Definition.GamePath.generic_string() != "BmGame/CookedPC/Maps/Frontend/Frontend.umap") {
            throw std::runtime_error("Graphics menu or frontend resource ownership differs from its declarations");
        }
        const auto profile = helen::script::LiveScriptProfile::Parse(helen::script::ScriptAssetReader::Read(root / "config/live-profiles/batman.graphics.live.json", 65536));
        if (profile.PackId != pack.Pack.Id || profile.BuildId != pack.Build.Id || profile.Id != active.LiveScriptIds[0] ||
            !profile.Menu || profile.Menu->Bindings.size() != 22 || profile.Events.size() != 1) {
            throw std::runtime_error("Staged graphics profile does not match its native pack owner");
        }
        if (combined) {
            const auto subtitle = helen::script::LiveScriptProfile::Parse(helen::script::ScriptAssetReader::Read(root / "config/live-profiles/batman.subtitle.live.json", 65536));
            if (subtitle.PackId != enabled[1] || subtitle.BuildId != pack.Build.Id || subtitle.Id != profiles[1] ||
                !subtitle.Menu || subtitle.ContainerName == profile.ContainerName || subtitle.WorkerSha256 != profile.WorkerSha256 ||
                active.VirtualFiles[1].PackId != enabled[1] || active.VirtualFiles[1].Definition.GamePath.generic_string() != "BmGame/CookedPC/BmGame.u") {
                throw std::runtime_error("Combined subtitle worker or pause resource ownership differs");
            }
            for (const auto& left : profile.Menu->Bindings) {
                for (const auto& right : subtitle.Menu->Bindings) {
                    if (left.Name == right.Name) { throw std::runtime_error("Combined workers claim the same menu callback"); }
                }
            }
        }
        const auto directory = pack.BuildDirectory / "recipes/graphics.apply";
        const auto recipe = helen::script::GraphicsRecipeAssets::Parse(helen::script::ScriptAssetReader::Read(directory / "graphics-recipe.json", 16384), directory);
        if (recipe.WindowField != 3 || recipe.ControlField != 0 || recipe.MirrorMask != 692 || recipe.Require("configFields").empty()) {
            throw std::runtime_error("Staged recipe composition differs from the approved graphics contract");
        }
        std::cout << (combined ? "BATMAN_COMBINED_NATIVE_DECLARATIONS_PASS\n" : "GRAPHICS_NATIVE_PACK_DECLARATIONS_PASS\n");
        return 0;
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
