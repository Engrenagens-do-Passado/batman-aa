#include "Int32PayloadLayout.h"
#include "ConfigPayloadField.h"
#include "LiveProfileReader.h"
#include <HelenHook/JsonParser.h>
#include <windows.h>
#include <algorithm>
#include <array>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>

namespace {
/** @brief Keeps fixture checks active in Release builds without touching game memory. */
void Require(bool condition, const char* message) {
    if (!condition) { throw std::runtime_error(message); }
}
/** @brief Reads one explicit bounded native descriptor without loading game code or permitting implicit defaults. */
std::string ReadDocument(const std::filesystem::path& path) {
    const auto size = std::filesystem::file_size(path);
    Require(size > 0 && size <= 32768, "Descriptor file exceeds parser bounds");
    std::ifstream input(path, std::ios::binary);
    std::string json(static_cast<std::size_t>(size), '\0');
    Require(static_cast<bool>(input.read(json.data(), static_cast<std::streamsize>(size))), "Cannot read complete descriptor");
    return json;
}
/** @brief Verifies the actual required cache links against independent retail key, field and offset literals. */
void Guards(const std::filesystem::path& path, const helen::script::Int32PayloadLayout& layout) {
    const auto links = helen::script::ConfigPayloadField::Parse(ReadDocument(path));
    const std::array<std::uint32_t,4> ids{63,0,12,13};
    const std::array<std::size_t,4> offsets{36,580,572,576};
    const std::array<std::wstring,4> keys{L"DirectionalLightmaps",L"Fullscreen",L"ResX",L"ResY"};
    const std::array<std::int32_t,4> values{1,0,2560,1440};
    std::array<std::byte,684> payload{};
    Require(links.size() == 4, "Required cache guard count changed");
    for (std::size_t index = 0; index < links.size(); ++index) {
        const auto& link = links[index];
        Require(link.PayloadField == ids[index] && link.Config.Section == L"SystemSettings" && link.Config.Key == keys[index],
            "Required cache guard targets changed");
        Require(link.Config.GetFormat() == (index < 2 ? helen::script::IniNumberFormat::Boolean : helen::script::IniNumberFormat::Integer),
            "Cache guard selected the wrong getter ABI");
        std::memcpy(payload.data() + offsets[index], &values[index], sizeof(std::int32_t));
        Require(layout.Read(payload, link.PayloadField) == values[index], "Cache guard reads the wrong payload offset");
        (void)link.Config.Encode(values[index]);
        bool rejected = false;
        try { (void)link.Config.Encode(index < 2 ? 2 : 0); } catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected, "Cache guard domain accepted invalid engine state");
    }
}
/** @brief Exercises the pack descriptor against independently recorded retail payload offsets. */
void ReadbackDeclarations(const std::filesystem::path& directory) {
    using namespace helen::script;
    const auto controlSource = helen::JsonParser::Parse(ReadDocument(directory / "settings-control-source.json"));
    const auto mirrorSource = helen::JsonParser::Parse(ReadDocument(directory / "renderer-mirror-source.json"));
    Require(controlSource.has_value() && mirrorSource.has_value(),"Missing native readback sources");
    LiveProfileReader::Object(*controlSource,1); LiveProfileReader::Object(*mirrorSource,1);
    Require(LiveProfileReader::Integer(*controlSource,"rva",1,4294967295.0) == 36441612 &&
        LiveProfileReader::Integer(*mirrorSource,"rva",1,4294967295.0) == 36441576,"Native readback locations changed");
    const auto control = Int32PayloadLayout::Parse(ReadDocument(directory / "settings-control-fields.json"));
    const auto mirrors = Int32PayloadLayout::Parse(ReadDocument(directory / "renderer-mirror-fields.json"));
    Require(control.ByteSize == 4 && control.RequireField(0).Offset == 0 && !control.RequireField(0).Writable,"Control layout changed");
    Require(mirrors.ByteSize == 20,"Mirror extent changed");
    const std::array<std::uint32_t,5> fields{5,9,4,7,2};
    const std::array<std::int32_t,5> raw{1,1,1,0,4};
    std::array<double,14> values{};
    std::array<std::byte,20> bytes{};
    std::memcpy(bytes.data(),raw.data(),bytes.size());
    for (std::size_t index = 0; index < fields.size(); ++index) {
        const auto& field = mirrors.RequireField(fields[index]);
        Require(field.Offset == index*4 && !field.Writable,"Renderer mirror role changed");
        values[fields[index]] = raw[index];
    }
    mirrors.RequireSelectedValues(bytes,values,692);
    for (std::uint32_t field : fields) {
        auto changed = values;
        changed[field] += 1;
        bool rejected = false;
        try { mirrors.RequireSelectedValues(bytes,changed,std::uint64_t{1} << field); }
        catch (const std::runtime_error&) { rejected = true; }
        Require(rejected,"Independent mirror mismatch was accepted");
    }
    const std::array<std::byte,4> idle{};
    control.RequireSelectedValues(idle,std::array<double,1>{0},1);
    bool busy = false;
    try { control.RequireSelectedValues(idle,std::array<double,1>{1},1); } catch (const std::runtime_error&) { busy = true; }
    Require(busy,"Control mismatch was accepted");
}
/** @brief Exercises the pack descriptor against independently recorded retail payload offsets. */
void Run(const std::filesystem::path& path) {
    ReadbackDeclarations(path.parent_path());
    using namespace helen::script;
    const std::string json = ReadDocument(path);
    const auto layout = Int32PayloadLayout::Parse(json);
    Guards(path.parent_path() / "cache-payload-guards.json", layout);
    Require(layout.ByteSize == 684, "Retail payload extent changed");
    const std::array<std::size_t, 14> offsets{580, 540, 584, 52, 588, 40, 60, 72, 96, 48, 0, 680, 572, 576};
    std::array<std::byte, 684> before;
    before.fill(std::byte{0xa5});
    const std::int32_t directional = 1;
    std::memcpy(before.data() + 0x24, &directional, sizeof(directional));
    Require(layout.Read(before, 63) == 1, "Directional lightmap guard field is missing or at the wrong offset");
    for (std::uint32_t field = 0; field < 14; ++field) {
        if (field == 10) { continue; }
        const std::int32_t value = static_cast<std::int32_t>(field + 100);
        std::memcpy(before.data() + offsets[field], &value, sizeof(value));
    }
    auto expected = before;
    std::vector<Int32PayloadEdit> edits;
    for (std::uint32_t field = 0; field < 14; ++field) {
        if (field == 10) { continue; }
        Require(layout.Read(before, field) == static_cast<std::int32_t>(field + 100), "Descriptor read selected the wrong retail field");
        if (field == 11) { continue; }
        const std::int32_t value = -static_cast<std::int32_t>(field + 1);
        edits.emplace_back(field, value);
        std::memcpy(expected.data() + offsets[field], &value, sizeof(value));
    }
    const auto result = layout.Build(before, edits);
    std::array<double, 14> selectedValues;
    for (std::size_t field = 0; field < selectedValues.size(); ++field) { selectedValues[field] = -static_cast<double>(field + 1); }
    Require(layout.BuildSelected(before, selectedValues, 13311) == result, "Selected-value projection disagrees with retail payload edits");
    Require(std::equal(result.begin(), result.end(), expected.begin(), expected.end()), "Retail edit lost data or changed an unrelated byte");
    Require(layout.Read(before, 0) == 100, "Retail edit mutated its source");
    for (std::uint32_t field = 0; field < 64; ++field) {
        if (field < 14 && field != 10 && field != 11) { continue; }
        bool rejected = false;
        try { (void)layout.Build(before, std::array<Int32PayloadEdit, 1>{Int32PayloadEdit(field, 1)}); }
        catch (const std::invalid_argument&) { rejected = true; }
        Require(rejected, "Descriptor widened writable authority beyond retail fields");
    }
    bool physxAbsent = false;
    try { (void)layout.Read(before, 10); } catch (const std::invalid_argument&) { physxAbsent = true; }
    Require(physxAbsent, "PhysX incorrectly acquired a payload binding");
}
}
/** @brief Reads only the explicitly supplied repository descriptor and uses owned byte fixtures. */
int main(int argc, char** argv) {
    SetErrorMode(0x8003);
    try {
        Require(argc == 2, "Supply the actual pack settings-payload.json");
        Run(std::filesystem::path(argv[1]));
        std::cout << "BATMAN_SETTINGS_PAYLOAD_PASS\n";
        return 0;
    } catch (const std::exception& error) { std::cerr << error.what() << '\n'; return 1; }
}
