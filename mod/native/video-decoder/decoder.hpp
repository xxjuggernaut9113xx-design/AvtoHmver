#pragma once

#include <algorithm>
#include <charconv>
#include <cstdint>
#include <filesystem>
#include <limits>
#include <memory>
#include <mutex>
#include <string>
#include <string_view>
#include <unordered_map>

namespace fanservice::video {
inline constexpr std::size_t maximum_entries = 10000;

inline bool digit(char c) { return c >= '0' && c <= '9'; }

inline bool valid_session(std::string_view session) {
    constexpr std::string_view prefix = "native-video-";
    if (!session.starts_with(prefix)) return false;
    session.remove_prefix(prefix.size());
    return !session.empty() && session.size() <= 160
        && std::ranges::any_of(session, digit)
        && std::ranges::all_of(session, [](char c) { return digit(c) || c == '-'; });
}

inline bool decimal(std::string_view s, std::uint64_t limit) {
    if (s.empty() || s.front() < '1' || s.front() > '9') return false;
    std::uint64_t n{};
    const auto result = std::from_chars(s.data(), s.data() + s.size(), n);
    return result.ec == std::errc{} && result.ptr == s.data() + s.size() && n <= limit;
}

// Return the common lease origin and token for a canonical companion URL.
inline std::string_view lease(std::string_view url) {
    constexpr std::string_view prefix = "http://127.0.0.1:";
    if (!url.starts_with(prefix)) return {};
    const auto port_end = url.find('/', prefix.size());
    if (port_end == url.npos || !decimal(url.substr(prefix.size(), port_end - prefix.size()), 65535)) return {};
    const auto token = url.substr(port_end + 1, 48);
    const auto id_start = port_end + 50;
    if (id_start >= url.size() || url[id_start - 1] != '/' ||
        !std::ranges::all_of(token, [](char c) { return digit(c) || (c >= 'a' && c <= 'f'); }) ||
        !decimal(url.substr(id_start), 9007199254740991ULL)) return {};
    return url.substr(0, id_start);
}

inline bool valid_member(std::string_view relative) {
    const auto pack_end = relative.find('\\');
    if (pack_end == relative.npos) return false;
    const auto pack = relative.substr(0, pack_end);
    constexpr std::string_view prefix = "fanservice-";
    if (!pack.starts_with(prefix) || pack.size() == prefix.size() ||
        !std::ranges::all_of(pack.substr(prefix.size()), [](char c) {
            return digit(c) || (c >= 'a' && c <= 'z') || c == '-';
        })) return false;
    constexpr std::string_view folder = "\\media\\";
    if (!relative.substr(pack_end).starts_with(folder)) return false;
    const auto name = relative.substr(pack_end + folder.size());
    if (name.empty() || name.front() == ' ' || name.back() == ' ' ||
        std::ranges::any_of(name, [](unsigned char c) {
            return c < 32 || std::string_view("<>:\"/\\|?*").find(static_cast<char>(c)) != std::string_view::npos;
        })) return false;
    const auto dot = name.rfind('.');
    if (dot == name.npos || dot == 0) return false;
    std::string ext(name.substr(dot));
    std::ranges::transform(ext, ext.begin(), [](char c) {
        return c >= 'A' && c <= 'Z' ? static_cast<char>(c + 'a' - 'A') : c;
    });
    return ext == ".mp4" || ext == ".m4v" || ext == ".webm" || ext == ".mov" || ext == ".mkv" || ext == ".avi";
}

enum class Status { idle, opening, ready, unavailable };
using Routes = std::unordered_map<std::string, std::string>;
using OpenInput = int (*)(struct AVFormatContext**, const char*, const struct AVInputFormat*, struct AVDictionary**);
using CloseInput = void (*)(AVFormatContext**);

inline std::string normalized_path(std::string_view path) {
    std::string result(path);
    std::ranges::transform(result, result.begin(), [](char c) {
        if (c == '/') return '\\';
        return c >= 'A' && c <= 'Z' ? static_cast<char>(c + 'a' - 'A') : c;
    });
    return result;
}

inline bool valid_route(std::string_view source, std::string_view extracted, std::string_view target) {
    return source.size() <= 4096 && source.starts_with(extracted) && target.size() <= 100 &&
        valid_member(source.substr(extracted.size())) && !lease(target).empty();
}

class Decoder {
    struct Generation {
        explicit Generation(Routes entries) : routes(std::move(entries)) {}
        const Routes routes;
        std::size_t opening{};
        Status last{Status::idle};
    };

    std::mutex lock_;
    std::shared_ptr<Generation> active_;
    std::uint64_t open_sequence_{};

public:
    void arm(Routes routes) {
        auto generation = std::make_shared<Generation>(std::move(routes));
        const std::lock_guard lock(lock_);
        active_ = std::move(generation);
    }

    void clear() {
        const std::lock_guard lock(lock_);
        active_.reset();
    }

    Status status() {
        const std::lock_guard lock(lock_);
        if (!active_) return Status::idle;
        return active_->opening ? Status::opening : active_->last;
    }

    int open(OpenInput original, CloseInput close, AVFormatContext** context, const char* filename,
             const AVInputFormat* format, AVDictionary** options) {
        std::shared_ptr<Generation> generation;
        std::string target;
        bool sequence_exhausted = false;
        if (filename) {
            const std::lock_guard lock(lock_);
            if (active_) {
                const auto route = active_->routes.find(normalized_path(filename));
                if (route != active_->routes.end()) {
                    if (open_sequence_ == std::numeric_limits<std::uint64_t>::max()) {
                        sequence_exhausted = true;
                    } else {
                        generation = active_;
                        target = route->second + "/open/" + std::to_string(++open_sequence_);
                        ++generation->opening;
                    }
                }
            }
        }
        if (sequence_exhausted) {
            if (context) *context = nullptr;
            return -1414092869;
        }
        if (!generation) return original(context, filename, format, options);

        // Keep FFmpeg's output private until the session generation is checked.
        auto opened = context ? *context : nullptr;
        const auto result = original(context ? &opened : nullptr, target.c_str(), format, options);
        {
            const std::lock_guard lock(lock_);
            --generation->opening;
            if (active_ == generation) {
                generation->last = result >= 0 ? Status::ready : Status::unavailable;
                if (context) *context = opened;
                return result;
            }
        }
        if (context) {
            if (opened) close(&opened);
            *context = nullptr;
        }
        // AVERROR_EXIT denotes an interrupted FFmpeg operation.
        return -1414092869;
    }
};
}
