#include "Int32PayloadLayout.h"
#include <windows.h>
#include <array>
#include <cstring>
#include <fstream>
#include <iostream>
#include <stdexcept>

namespace {
/** @brief Keeps retail-layout assertions active in optimized test builds. */
void Require(bool value) { if (!value) { throw std::runtime_error("Viewport field declaration mismatch"); } }
/** @brief Checks the actual pack file against independent legacy offsets and read-only authority. */
void Run(const char* path) {
    std::ifstream file(path,std::ios::binary | std::ios::ate);
    Require(static_cast<bool>(file));
    const auto size = file.tellg();
    Require(size > 0 && size <= 32768);
    std::string json(static_cast<std::size_t>(size),'\0');
    file.seekg(0);
    Require(static_cast<bool>(file.read(json.data(),static_cast<std::streamsize>(size))));
    const auto layout = helen::script::Int32PayloadLayout::Parse(json);
    Require(layout.ByteSize == 132);
    const std::array<std::size_t,6> offsets{76,80,88,96,100,128};
    const std::array<std::int32_t,6> values{1920,1080,5,-2023406815,0,0};
    std::array<std::byte,132> bytes;
    bytes.fill(std::byte{0xa5});
    for (std::size_t index = 0; index < offsets.size(); ++index) {
        std::memcpy(bytes.data()+offsets[index],&values[index],sizeof(std::int32_t));
    }
    for (std::uint32_t field = 0; field < 6; ++field) {
        Require(layout.Read(bytes,field) == values[field]);
        const auto& declaration = layout.RequireField(field);
        Require(declaration.Offset == offsets[field] && !declaration.Writable);
    }
    for (std::uint32_t field = 0; field < 64; ++field) {
        bool writeRejected = false;
        try { (void)layout.Build(bytes,std::array<helen::script::Int32PayloadEdit,1>{helen::script::Int32PayloadEdit(field,1)}); }
        catch (const std::invalid_argument&) { writeRejected = true; }
        Require(writeRejected);
        if (field >= 6) {
            bool readRejected = false;
            try { (void)layout.Read(bytes,field); } catch (const std::invalid_argument&) { readRejected = true; }
            Require(readRejected);
        }
    }
}
}
/** @brief Reads only the explicit descriptor and operates on owned bytes, never game memory. */
int main(int argc, char** argv) {
    SetErrorMode(0x8003);
    try { Require(argc == 2); Run(argv[1]); std::cout << "BATMAN_VIEWPORT_FIELDS_PASS\n"; return 0; }
    catch (const std::exception& error) { std::cerr << error.what() << '\n'; return 1; }
}
