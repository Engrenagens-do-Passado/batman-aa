#include "FullStateIniProposal.h"
#include "NumericStateCodec.h"
#include "GraphicsTransactionPolicy.h"
#include "GraphicsRecipeAssets.h"
#include "LiveProfileReader.h"
#include "Int32PayloadLayout.h"
#include <HelenHook/JsonParser.h>
#include <HelenHook/SessionIniOverlay.h>
#include <windows.h>
#include <array>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <optional>
#include <cstring>
#include <algorithm>
#include <limits>

namespace {
/** @brief Keeps candidate assertions active in optimized fixture builds. */
void Require(bool condition) {
    if (!condition) { throw std::runtime_error("Batman config field assertion failed"); }
}
/** @brief Loads one explicit bounded artifact without interpreting or rewriting it. */
std::string ReadText(const std::filesystem::path& path) {
    std::ifstream input(path, std::ios::binary | std::ios::ate);
    if (!input) { throw std::runtime_error("Batman config field candidate is missing"); }
    const std::streamoff size = input.tellg();
    Require(size > 0 && size <= 65536);
    std::string bytes(static_cast<std::size_t>(size), '\0');
    input.seekg(0);
    Require(static_cast<bool>(input.read(bytes.data(), static_cast<std::streamsize>(size))));
    return bytes;
}
/** @brief Loads a bounded explicit test artifact through the production JSON parser. */
helen::JsonValue ReadDocument(const char* path) {
    const auto root = helen::JsonParser::Parse(ReadText(path));
    Require(static_cast<bool>(root));
    return *root;
}
/** @brief Loads the actual pack field declarations without deriving expected mappings from them. */
helen::script::LiveIniGrant ReadGrant(const char* path) { return helen::script::LiveIniGrant(ReadDocument(path)); }
/** @brief Reads numeric fixture arrays without coercion; the production validator enforces field constraints. */
std::vector<double> Values(const helen::JsonValue& source, const char* name) {
    std::vector<double> values;
    for (const auto& entry : helen::script::LiveProfileReader::Array(source, name, 64)) {
        const auto number = entry.AsNumber();
        Require(static_cast<bool>(number));
        values.push_back(*number);
    }
    return values;
}
/** @brief Stages one real callback's validated edits into an owned session route and checks every byte against independent fixture expectations. */
void StageCase(const std::filesystem::path& directory, std::span<const helen::IniValueEdit> edits,
    const std::vector<helen::JsonValue>& expected, int actualDetail) {
    Require(std::filesystem::create_directory(directory));
    const std::filesystem::path original = directory / "preferences.ini";
    const std::string before = "; untouched fixture comment\r\n[SystemSettings]\r\nFullscreen=False\r\nUseVsync=True\r\n"
        "MaxMultisamples=1\r\nBloom=False\r\nDynamicShadows=False\r\nMotionBlur=False\r\nDistortion=False\r\n"
        "FogVolumes=False\r\nDisableSphericalHarmonicLights=True\r\nAmbientOcclusion=False\r\nStereo=False\r\n"
        "ResX=1920\r\nResY=1080\r\nDetailMode=" + std::to_string(actualDetail) +
        "\r\nUnrelated=keep\r\n[Engine.Engine]\r\nPhysXLevel=0\r\n";
    std::string after = before;
    for (const auto& edit : expected) {
        const std::string key = helen::script::LiveProfileReader::Text(edit, "key");
        const std::string value = helen::script::LiveProfileReader::Text(edit, "value");
        const std::string prefix = "\r\n" + key + "=";
        const std::size_t start = after.find(prefix);
        Require(start != std::string::npos);
        const std::size_t valueStart = start + prefix.size();
        const std::size_t end = after.find("\r\n", valueStart);
        Require(end != std::string::npos);
        after.replace(valueStart, end - valueStart, value);
    }
    std::ofstream file(original, std::ios::binary);
    file << before;
    file.close();
    Require(!file.fail());
    helen::FileWriteRoutingService routing(directory / "cache", directory);
    DWORD error = 0;
    Require(routing.Initialize({{"graphics-session", original, helen::FileWritePolicy::Redirect,
        helen::FileReadPolicy::Redirected}}, error));
    helen::SessionIniOverlay overlay(routing, original);
    const auto snapshot = overlay.Capture();
    Require(snapshot.Content() == before);
    overlay.Stage(edits, snapshot);
    overlay.VerifyOriginal(snapshot);
    Require(overlay.ReadBytes(original) == before && overlay.ReadBytes(overlay.RequirePath()) == after);
}
/** @brief Compares the complete projected payload against literal retail offsets and independent expected edits, including opaque bytes. */
void PayloadCase(const helen::script::Int32PayloadLayout& layout, std::span<const double> baseline,
    std::span<const double> proposal, const std::vector<helen::JsonValue>& edits) {
    Require(layout.ByteSize == 684 && baseline.size() == 15 && proposal.size() == 16);
    const std::array<std::size_t, 14> offsets{580,540,584,52,588,40,60,72,96,48,0,680,572,576};
    const std::array<const char*, 14> keys{"Fullscreen","UseVsync","MaxMultisamples","Bloom","DynamicShadows",
        "MotionBlur","Distortion","FogVolumes","DisableSphericalHarmonicLights","AmbientOcclusion","PhysXLevel","Stereo","ResX","ResY"};
    std::array<std::byte, 684> before;
    before.fill(std::byte{0xa5});
    for (std::size_t field = 0; field < offsets.size(); ++field) {
        if (field == 10) { continue; }
        const std::int32_t value = static_cast<std::int32_t>(baseline[field]);
        std::memcpy(before.data() + offsets[field], &value, sizeof(value));
    }
    auto expected = before;
    for (const auto& edit : edits) {
        const std::string key = helen::script::LiveProfileReader::Text(edit, "key");
        if (key == "PhysXLevel" || key == "DetailMode") { continue; }
        const auto found = std::find(keys.begin(), keys.end(), key);
        Require(found != keys.end());
        const std::size_t field = static_cast<std::size_t>(found - keys.begin());
        Require(field != 11);
        const std::string encoded = helen::script::LiveProfileReader::Text(edit, "value");
        const std::int32_t value = encoded == "True" ? 1 : (encoded == "False" ? 0 : std::stoi(encoded));
        std::memcpy(expected.data() + offsets[field], &value, sizeof(value));
    }
    const auto actual = layout.BuildSelected(before, proposal.subspan(1), static_cast<std::uint64_t>(proposal[0]) & 13311);
    Require(std::equal(actual.begin(), actual.end(), expected.begin(), expected.end()));
}
/** @brief Passes actual compiled TypeScript proposals through native INI/payload validation and optionally real session staging. */
void WorkerCases(const char* fieldsPath, const char* casesPath, const std::optional<std::filesystem::path>& output) {
    using helen::script::LiveProfileReader;
    const auto grant = ReadGrant(fieldsPath);
    const auto layout = helen::script::Int32PayloadLayout::Parse(
        ReadText(std::filesystem::path(fieldsPath).parent_path() / "settings-payload.json"));
    const helen::script::FullStateIniProposal validator(grant);
    const auto codec = helen::script::NumericStateCodec::Parse(
        ReadText(std::filesystem::path(fieldsPath).parent_path() / "state-codec.json"));
    const auto policy = helen::script::GraphicsTransactionPolicy::Parse(
        ReadText(std::filesystem::path(fieldsPath).parent_path() / "transaction-policy.json"),grant);
    const auto document = ReadDocument(casesPath);
    LiveProfileReader::Object(document, 1);
    const auto& cases = LiveProfileReader::Array(document, "cases", 32);
    Require(cases.size() == 17);
    std::size_t caseIndex = 0;
    for (const auto& entry : cases) {
        LiveProfileReader::Object(entry, 5);
        const auto baseline = Values(entry, "baseline");
        const auto menu = Values(entry, "menu");
        const auto proposal = Values(entry, "proposal");
        const auto request = Values(entry, "request");
        Require(baseline.size()==15 && baseline[2]==1);
        auto captured = baseline;
        captured[2] = 0;
        const auto edits = validator.BuildFromRequest(codec,captured,request,proposal,policy.DerivedTriggers);
        const auto display = policy.Display(proposal);
        const auto mask = static_cast<std::uint32_t>(proposal[0]);
        Require(display.Width==proposal[13] && display.Height==proposal[14] && display.Fullscreen==proposal[1] &&
            display.Vsync==(proposal[2]==1) && display.Samples==proposal[3] &&
            display.UpdateVsync==((mask & 2)!=0) && display.UpdateSamples==((mask & 4)!=0));
        if (caseIndex==0) {
            auto derivedOnly = proposal;
            derivedOnly[0]=16384; derivedOnly[15]=1;
            bool rejected = false;
            try { (void)validator.BuildFromRequest(codec,captured,request,derivedOnly,1016); }
            catch (const std::invalid_argument&) { rejected=true; }
            Require(rejected);
            auto substitutedDraft = proposal;
            substitutedDraft[0]=1; substitutedDraft[1]=1;
            rejected=false;
            try { (void)validator.BuildFromRequest(codec,captured,request,substitutedDraft,1016); }
            catch (const std::invalid_argument&) { rejected=true; }
            Require(rejected);
        }
        auto staleMenu = menu;
        staleMenu[0] = 1 - staleMenu[0];
        bool staleRejected = false;
        try { (void)validator.BuildFromMenuBaseline(codec,captured,staleMenu,proposal); }
        catch (const std::runtime_error&) { staleRejected = true; }
        Require(staleRejected);
        const auto& expected = LiveProfileReader::Array(entry, "edits", 15);
        Require(edits.size() == expected.size());
        for (std::size_t index = 0; index < edits.size(); ++index) {
            LiveProfileReader::Object(expected[index], 3);
            const std::string section = LiveProfileReader::Text(expected[index], "section");
            const std::string key = LiveProfileReader::Text(expected[index], "key");
            const std::string value = LiveProfileReader::Text(expected[index], "value");
            Require(edits[index].Section == std::wstring(section.begin(), section.end()) &&
                edits[index].Key == std::wstring(key.begin(), key.end()) && edits[index].Value == std::wstring(value.begin(), value.end()));
        }
        if (output) {
            Require(std::equal(baseline.begin(),baseline.begin()+14,
                std::array<double,14>{0,1,1,0,0,0,0,0,1,0,0,0,1920,1080}.begin()));
            StageCase(*output / std::to_string(caseIndex), edits, expected, static_cast<int>(baseline[14]));
        }
        PayloadCase(layout, baseline, proposal, expected);
        ++caseIndex;
    }
    std::cout << "BATMAN_COMPILED_PROPOSALS_NATIVE_PASS\n";
    std::cout << "BATMAN_COMPILED_PROPOSALS_PAYLOAD_PASS\n";
    if (output) { std::cout << "BATMAN_COMPILED_PROPOSALS_SESSION_PASS\n"; }
}
/** @brief Rejects one malformed role declaration through the production parser, without activating any engine binding. */
void RejectPolicyMember(const helen::script::LiveIniGrant& grant, std::string_view member, std::string_view replacement) {
    std::string json = R"({"eventId":31,"payloadMask":13311,"derivedTriggers":1016,"fullscreenField":0,"vsyncField":1,"samplesField":2,"scalarField":10,"widthField":12,"heightField":13})";
    const std::string prefix = "\"" + std::string(member) + "\":";
    const std::size_t start = json.find(prefix);
    Require(start != std::string::npos);
    const std::size_t value = start + prefix.size();
    json.replace(value, json.find_first_of(",}", value) - value, replacement);
    bool rejected = false;
    try { (void)helen::script::GraphicsTransactionPolicy::Parse(json, grant); }
    catch (const std::invalid_argument&) { rejected = true; }
    Require(rejected);
}
/** @brief Guards native role authority and display extraction against malformed masks, aliases, readonly fields and invalid numeric proposals. */
void PolicyCases(const char* path) {
    const auto grant = ReadGrant(path);
    const auto policy = helen::script::GraphicsTransactionPolicy::Parse(
        ReadText(std::filesystem::path(path).parent_path() / "transaction-policy.json"), grant);
    for (std::string_view value : {"0", "-1", "1.5", "4294967296", "true"}) {
        RejectPolicyMember(grant, "eventId", value);
    }
    for (std::string_view value : {"1", "11", "14", "15", "-1", "12.5"}) {
        RejectPolicyMember(grant, "widthField", value);
    }
    for (std::string_view value : {"0", "13310", "14335", "15359", "29695"}) {
        RejectPolicyMember(grant, "payloadMask", value);
    }
    for (std::string_view value : {"1024", "16384", "-1"}) {
        RejectPolicyMember(grant, "derivedTriggers", value);
    }
    const std::array<double,16> valid{0,0,1,1,0,0,0,0,0,1,0,0,0,1920,1080,0};
    const auto display = policy.Display(valid);
    Require(display.Width == 1920 && display.Height == 1080 && display.Fullscreen == 0 &&
        display.Vsync && display.Samples == 1 && !display.UpdateVsync && !display.UpdateSamples);
    for (double mask : {-1.0, 0.5, 2048.0, 2147483648.0, std::numeric_limits<double>::infinity(),
        std::numeric_limits<double>::quiet_NaN()}) {
        auto proposal = valid;
        proposal[0] = mask;
        bool rejected = false;
        try { (void)policy.Display(proposal); }
        catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected);
    }
    for (std::size_t length : {std::size_t{0}, std::size_t{1}, std::size_t{15}}) {
        bool rejected = false;
        try { (void)policy.Display(std::span(valid).first(length)); }
        catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected);
    }
    std::cout << "BATMAN_GRAPHICS_POLICY_BOUNDARIES_PASS\n";
}
/** @brief Rejects one deliberately malformed recipe declaration without relying on missing native engine state. */
void RejectRecipeValue(const std::string& json,const std::filesystem::path& directory,std::string_view original,std::string_view replacement) {
    auto invalid = json;
    const auto position = invalid.find(original);
    Require(position != std::string::npos);
    invalid.replace(position,original.size(),replacement);
    bool rejected = false;
    try { (void)helen::script::GraphicsRecipeAssets::Parse(invalid,directory); }
    catch (const std::invalid_argument&) { rejected = true; }
    Require(rejected);
}
/** @brief Loads every real recipe asset through the bounded native loader and verifies explicit composition roles without accessing the engine. */
void RecipeCases(const char* path) {
    const auto directory = std::filesystem::absolute(path).parent_path().lexically_normal();
    const auto json = ReadText(directory / "graphics-recipe.json");
    const auto recipe = helen::script::GraphicsRecipeAssets::Parse(json,directory);
    Require(recipe.WindowField == 3 && recipe.ControlField == 0 && recipe.MirrorMask == 692 &&
        recipe.FormatFields == std::vector<std::uint32_t>{0,1,2} && recipe.PreflightGuardFields == std::vector<std::uint32_t>{63});
    const auto grantDocument = helen::JsonParser::Parse(recipe.Require("configFields"));
    Require(static_cast<bool>(grantDocument));
    const helen::script::LiveIniGrant grant(*grantDocument);
    const auto policy = helen::script::GraphicsTransactionPolicy::Parse(recipe.Require("transactionPolicy"),grant);
    Require(policy.EventId == 31 && policy.PayloadMask == 13311 && policy.DerivedTriggers == 1016);
    Require(recipe.Require("payloadLayout") == ReadText(directory / "settings-payload.json"));
    bool rejected = false;
    try { (void)recipe.Require("unknownRole"); } catch (const std::invalid_argument&) { rejected = true; }
    Require(rejected);
    RejectRecipeValue(json,directory,"owner-thread.json","../owner-thread.json");
    RejectRecipeValue(json,directory,"owner-thread.json","C:/owner-thread.json");
    RejectRecipeValue(json,directory,"ownerThread","unapprovedRole");
    RejectRecipeValue(json,directory,"graphics-session-x86-v1","graphics-session-x86-v2");
    RejectRecipeValue(json,directory,"\"mirrorMask\": 692","\"mirrorMask\": 0");
    RejectRecipeValue(json,directory,"\"windowField\": 3","\"windowField\": 64");
    RejectRecipeValue(json,directory,"[0, 1, 2]","[0, 1, 1]");
    RejectRecipeValue(json,directory,"[0, 1, 2]","[0, 1.5, 2]");
    RejectRecipeValue(json,directory,"[63]","[]");
    std::cout << "BATMAN_GRAPHICS_RECIPE_ASSETS_PASS\n";
}
/** @brief Verifies each real mapping with literal expected output rather than rebuilding expectations from the candidate. */
void Run(const char* path) {
    const auto grant = ReadGrant(path);
    Require(grant.Route == "graphics-session" && grant.Fields.size() == 15);
    const std::array<const wchar_t*, 15> keys{L"Fullscreen",L"UseVsync",L"MaxMultisamples",L"Bloom",L"DynamicShadows",
        L"MotionBlur",L"Distortion",L"FogVolumes",L"DisableSphericalHarmonicLights",L"AmbientOcclusion",L"PhysXLevel",
        L"Stereo",L"ResX",L"ResY",L"DetailMode"};
    const std::array<double,15> baseline{0,1,1,1,1,0,0,0,0,0,0,0,1280,720,1};
    const std::array<double,15> selected{1,0,16,0,0,1,1,1,1,1,2,1,1920,1080,2};
    const std::array<const wchar_t*,15> expected{L"True",L"False",L"16",L"False",L"False",L"True",L"True",L"True",
        L"True",L"True",L"2",L"True",L"1920",L"1080",L"2"};
    const helen::script::FullStateIniProposal validator(grant);
    std::array<double,16> proposal;
    proposal[0] = 0;
    for (std::size_t index = 0; index < baseline.size(); ++index) { proposal[index + 1] = baseline[index]; }
    Require(validator.Build(baseline, proposal).empty());
    for (std::size_t index = 0; index < baseline.size(); ++index) {
        proposal[0] = static_cast<double>(std::uint32_t{1} << index);
        proposal[index + 1] = selected[index];
        if (index == 11) {
            bool rejected = false;
            try { (void)validator.Build(baseline, proposal); } catch (const std::invalid_argument&) { rejected = true; }
            Require(rejected);
        } else {
            const auto edits = validator.Build(baseline, proposal);
            Require(edits.size() == 1 && edits[0].Key == keys[index] && edits[0].Value == expected[index] &&
                edits[0].Section == (index == 10 ? L"Engine.Engine" : L"SystemSettings"));
        }
        proposal[index + 1] = baseline[index];
    }
    for (int value : {0,3,5,6,7,9,15,17}) {
        bool rejected = false;
        try { (void)grant.Fields[2].Encode(value); } catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected);
    }
    for (int value : {1,2,4,8,16}) { Require(grant.Fields[2].Encode(value).Value == std::to_wstring(value)); }
    for (std::size_t field : {std::size_t{10},std::size_t{14}}) {
        bool rejected = false;
        try { (void)grant.Fields[field].Encode(3); } catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected);
    }
    for (std::size_t field : {std::size_t{12},std::size_t{13}}) {
        bool rejected = false;
        try { (void)grant.Fields[field].Encode(0); } catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected);
    }
}
}
/** @brief Validates explicit artifacts, with optional file staging restricted to a fresh direct child of repository output; no engine or worker runs. */
int main(int argc, char** argv) {
    SetErrorMode(0x8003);
    try {
        Require(argc >= 2 && argc <= 4);
        std::optional<std::filesystem::path> output;
        if (argc == 4) {
            output = std::filesystem::absolute(argv[3]).lexically_normal();
            const auto repository = std::filesystem::path(__FILE__).parent_path().parent_path().parent_path().parent_path().parent_path();
            Require(output->parent_path() == repository / "output" && std::filesystem::create_directory(*output));
        }
        Run(argv[1]);
        PolicyCases(argv[1]);
        RecipeCases(argv[1]);
        if (argc >= 3) { WorkerCases(argv[1], argv[2], output); }
        std::cout << "BATMAN_CONFIG_FIELDS_PASS\n";
        return 0;
    }
    catch (const std::exception& error) { std::cerr << error.what() << '\n'; return 1; }
}
