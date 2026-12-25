#include "LiveScriptEngine.h"
#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <fstream>
#include <iterator>
#include <stdexcept>

namespace {
/** @brief Gives each script evaluation its own bounded wall clock on the engine owner thread. */
std::chrono::steady_clock::time_point Deadline() {
    return std::chrono::steady_clock::now() + std::chrono::seconds(1);
}

/** @brief Loads exactly the staged handler, without appending a registration or exposing host APIs. */
void Load(helen::script::LiveScriptEngine& engine, const char* path) {
    std::ifstream file(path, std::ios::binary);
    if (!file) { throw std::runtime_error("Missing staged policy"); }
    const std::string source(std::istreambuf_iterator<char>{file}, {});
    engine.Initialize(source, Deadline());
}

/** @brief Exercises a complete numeric proposal, leaving native writes to the separate transaction tests. */
void Verify(helen::script::LiveScriptEngine& engine, std::uint32_t event, std::span<const double> input,
    const std::vector<double>& expected) {
    if (engine.Dispatch(event, input, Deadline()) != expected) {
        throw std::runtime_error("Unexpected value for Asylum menu event " + std::to_string(event));
    }
}

/** @brief Checks all sizes, toggles and opacity levels against the numeric values published by the native profile. */
void Captions(const char* path) {
    helen::script::LiveScriptEngine engine;
    Load(engine, path);
    Verify(engine, 24, std::array<double,2>{0, 0}, {4});
    constexpr std::array<double,6> scales{1, 1.5, 2, 4, 6, 8};
    for (std::size_t i = 0; i < scales.size(); ++i) {
        const double choice = static_cast<double>(i);
        Verify(engine, 23, std::array<double,1>{choice}, {choice + 5, scales[i]});
        Verify(engine, 24, std::array<double,2>{1, choice + 5}, {scales[i]});
    }
    for (std::uint32_t event = 41; event <= 44; ++event) {
        const int maximum = event == 44 ? 4 : 1;
        for (int choice = 0; choice <= maximum; ++choice) {
            const double value = static_cast<double>(choice);
            Verify(engine, event, std::array<double,1>{value}, {value});
        }
    }
}

/** @brief Checks window mode, VSync, AA, effects, PhysX and both display dimensions in one retained interpreter. */
void Graphics(const char* path) {
    helen::script::LiveScriptEngine engine;
    Load(engine, path);
    constexpr std::array<double,14> baseline{0,1,0,0,0,0,0,0,0,0,0,0,1920,1080};
    constexpr std::array<double,14> draft{1,0,5,1,1,1,1,1,1,1,2,0,2560,1440};
    constexpr std::array<double,14> encoded{1,0,16,1,1,1,1,1,0,1,2,0,2560,1440};
    const std::vector<double> original{0,0,1,1,0,0,0,0,0,1,0,0,0,1920,1080,0};
    std::array<double,30> inputs{};
    inputs[0] = 14335;
    std::copy(baseline.begin(), baseline.end(), inputs.begin() + 1);
    std::copy(baseline.begin(), baseline.end(), inputs.begin() + 15);
    Verify(engine, 31, inputs, original);
    for (std::size_t index = 0; index < draft.size(); ++index) {
        if (index == 11) { continue; } // Stereo is unavailable in the retail profile.
        inputs[15 + index] = draft[index];
        std::vector<double> expected = original;
        expected[0] = static_cast<double>(1u << index);
        expected[1 + index] = encoded[index];
        if (index >= 3 && index <= 9) {
            expected[0] += 16384;
            expected.back() = index == 9 ? 2 : 1;
        }
        Verify(engine, 31, inputs, expected);
        inputs[15 + index] = baseline[index];
    }
    Verify(engine, 31, inputs, original);
}
}

/** @brief Runs both original worker entries without opening the game or the user's settings. */
int main(int argc, char** argv) {
    try {
        if (argc != 3) { throw std::invalid_argument("Expected graphics and subtitle handlers"); }
        Graphics(argv[1]);
        Captions(argv[2]);
        std::puts("ASYLUM_POLICY_PASS graphics=15 captions=24");
        return 0;
    } catch (const std::exception& error) {
        std::fprintf(stderr, "%s\n", error.what());
        return 1;
    }
}
