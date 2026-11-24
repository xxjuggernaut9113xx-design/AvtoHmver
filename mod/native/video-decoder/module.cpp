#define NOMINMAX
#define WIN32_LEAN_AND_MEAN
#include <Windows.h>
#include <bcrypt.h>
#include <array>
#include <filesystem>
#include <stdexcept>
#include <LuaMadeSimple/LuaMadeSimple.hpp>
#include "decoder.hpp"

namespace {
using RC::LuaMadeSimple::Lua;
using namespace fanservice::video;

constexpr char game_hash[] = "a8f46896593d8724cefb9a232db5772df48ae5731da78cfacbec82e98d040c10";
constexpr char loader_hash[] = "ce5e3c46a920cc00b2817ac61e438c9162830290379d0b5b9c4dfc2b29459290";
constexpr char avformat_hash[] = "233cd46f0f5860c032d65d7bd124ae945470883b85e1d1bc248991fe8115a28e";
constexpr std::uintptr_t open_iat_rva = 0xBEEC4D8;
Decoder decoder;
OpenInput original_open{};
CloseInput close_input{};
std::string extracted;

std::wstring module_path(HMODULE module) {
    std::wstring value(32768, L'\0');
    const auto size = GetModuleFileNameW(module, value.data(), static_cast<DWORD>(value.size()));
    if (!size || size >= value.size()) throw std::runtime_error("Module path unavailable.");
    value.resize(size);
    return value;
}

std::string sha256(const std::wstring& path) {
    BCRYPT_ALG_HANDLE algorithm{};
    BCRYPT_HASH_HANDLE hash{};
    HANDLE file = INVALID_HANDLE_VALUE;
    const auto cleanup = [&] {
        if (file != INVALID_HANDLE_VALUE) CloseHandle(file);
        if (hash) BCryptDestroyHash(hash);
        if (algorithm) BCryptCloseAlgorithmProvider(algorithm, 0);
    };
    try {
        if (BCryptOpenAlgorithmProvider(&algorithm, BCRYPT_SHA256_ALGORITHM, nullptr, 0) < 0 ||
            BCryptCreateHash(algorithm, &hash, nullptr, 0, nullptr, 0, 0) < 0)
            throw std::runtime_error("SHA-256 unavailable.");
        file = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, nullptr,
                           OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, nullptr);
        if (file == INVALID_HANDLE_VALUE) throw std::runtime_error("Identity file unreadable.");
        std::array<UCHAR, 65536> data{};
        for (;;) {
            DWORD read{};
            if (!ReadFile(file, data.data(), static_cast<DWORD>(data.size()), &read, nullptr))
                throw std::runtime_error("Identity read failed.");
            if (!read) break;
            if (BCryptHashData(hash, data.data(), read, 0) < 0)
                throw std::runtime_error("Identity hash failed.");
        }
        std::array<UCHAR, 32> digest{};
        if (BCryptFinishHash(hash, digest.data(), static_cast<ULONG>(digest.size()), 0) < 0)
            throw std::runtime_error("Identity digest failed.");
        constexpr char hex[] = "0123456789abcdef";
        std::string result;
        for (auto byte : digest) {
            result += hex[byte >> 4];
            result += hex[byte & 15];
        }
        cleanup();
        return result;
    } catch (...) {
        cleanup();
        throw;
    }
}

int hooked_open(AVFormatContext** context, const char* filename,
                const AVInputFormat* format, AVDictionary** options) noexcept {
    try {
        return decoder.open(original_open, close_input, context, filename, format, options);
    } catch (...) {
        // A failure inside the adapter leaves ordinary file playback available.
        return original_open(context, filename, format, options);
    }
}

bool register_decoder() {
    if (original_open) return true;
    const auto game = GetModuleHandleW(nullptr);
    const auto loader = GetModuleHandleW(L"UE4SS.dll");
    const auto avformat = GetModuleHandleW(L"avformat-61.dll");
    if (!game || !loader || !avformat) return false;
    const auto game_path = module_path(game);
    if (sha256(game_path) != game_hash || sha256(module_path(loader)) != loader_hash ||
        sha256(module_path(avformat)) != avformat_hash) return false;
    const auto open = reinterpret_cast<OpenInput>(GetProcAddress(avformat, "avformat_open_input"));
    const auto close = reinterpret_cast<CloseInput>(GetProcAddress(avformat, "avformat_close_input"));
    auto* slot = reinterpret_cast<void**>(reinterpret_cast<std::uintptr_t>(game) + open_iat_rva);
    if (!open || !close || *slot != reinterpret_cast<void*>(open)) return false;

    // The supported executable is CockHero/Binaries/Win64/CockHero.exe.
    const auto directory = std::filesystem::path(game_path).parent_path().parent_path().parent_path() / "Extracted";
    const auto path = directory.u8string();
    extracted = normalized_path(std::string(path.begin(), path.end())) + '\\';

    // The game's import slot outlives a Lua reload. Keep the callback mapped
    // before changing the slot and only replace the exact FFmpeg import.
    HMODULE pinned{};
    if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN,
                           reinterpret_cast<LPCWSTR>(&hooked_open), &pinned)) return false;
    DWORD protection{};
    if (!VirtualProtect(slot, sizeof(*slot), PAGE_READWRITE, &protection)) return false;
    original_open = open;
    close_input = close;
    const auto previous = InterlockedCompareExchangePointer(slot, reinterpret_cast<void*>(&hooked_open),
                                                            reinterpret_cast<void*>(open));
    DWORD ignored{};
    VirtualProtect(slot, sizeof(*slot), protection, &ignored);
    if (previous == reinterpret_cast<void*>(open)) return true;
    original_open = nullptr;
    close_input = nullptr;
    return false;
}

int arm(const Lua& lua) {
    if (lua.get_stack_size() != 2 || !lua.is_string(1) || !lua.is_table(2))
        throw std::runtime_error("FanserviceVideoArm requires a session and route table.");
    const std::string session(lua.get_string(1));
    if (!valid_session(session)) throw std::runtime_error("Invalid decoder session.");
    Routes routes;
    std::string common;
    // get_string consumes the first argument. The table is now at index 1.
    lua.for_each_in_table([&](RC::LuaMadeSimple::LuaTableReference entry) {
        if (!entry.key.is_string() || !entry.value.is_string())
            throw std::runtime_error("Decoder map entries must be strings.");
        auto source = normalized_path(entry.key.get_string());
        std::string target(entry.value.get_string());
        if (!valid_route(source, extracted, target))
            throw std::runtime_error("Decoder map contains an invalid route.");
        const auto origin = lease(target);
        if (common.empty()) common.assign(origin);
        if (common != origin) throw std::runtime_error("Decoder map must use one companion lease.");
        if (!routes.emplace(std::move(source), std::move(target)).second)
            throw std::runtime_error("Duplicate decoder source.");
        if (routes.size() > maximum_entries) throw std::runtime_error("Decoder map is too large.");
        return false;
    });
    if (routes.empty()) throw std::runtime_error("Decoder map is empty.");
    decoder.arm(std::move(routes));
    lua.set_bool(true);
    lua.set_string("armed");
    return 2;
}

int clear(const Lua& lua) {
    if (lua.get_stack_size() != 0) throw std::runtime_error("FanserviceVideoClear takes no arguments.");
    decoder.clear();
    return 0;
}

int status(const Lua& lua) {
    if (lua.get_stack_size() != 0) throw std::runtime_error("FanserviceVideoStatus takes no arguments.");
    constexpr std::array names{"idle", "opening", "ready", "unavailable"};
    lua.set_string(names[static_cast<std::size_t>(decoder.status())]);
    return 1;
}
}

extern "C" __declspec(dllexport) int luaopen_fanservice_video_decoder(lua_State* state) {
    if (!state) return 0;
    Lua lua(state);
    try {
        if (!register_decoder()) throw std::runtime_error("The verified v0.05.1 FFmpeg import is unavailable.");
        lua.register_function("FanserviceVideoArm", arm);
        lua.register_function("FanserviceVideoClear", clear);
        lua.register_function("FanserviceVideoStatus", status);
        return 0;
    } catch (const std::exception& error) {
        lua.set_string(error.what());
        return 1;
    }
}
