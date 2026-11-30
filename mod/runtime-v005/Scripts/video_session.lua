-- Single-use native video handoff.  The command is only trusted for the
-- generation/profile which was current when it was prepared.
local Video = {}

local function fail(message) error(message, 2) end
local function token(value)
    return type(value) == 'string' and value:match('^[%d%-]+$') and #value <= 160 and value:match('%d') ~= nil
end
local function absolute_path(value)
    if type(value) ~= 'string' or #value > 4096 or
        not value:match('^[A-Za-z]:[\\/][^<>:"|%?%*%z\1-\31]+$') then return false end
    local folded = value:gsub('\\', '/'):lower()
    return not folded:find('/../', 1, true) and not folded:find('/./', 1, true) and
        folded:match('/cockhero/extracted/fanservice%-[a-z0-9%-]+/media/[^/]+$') ~= nil
end
local function relay_url(value)
    if type(value) ~= 'string' or #value > 100 then return false end
    local port, lease, id = value:match('^http://127%.0%.0%.1:([1-9]%d*)/([a-f0-9]+)/([1-9]%d*)$')
    return port and #port <= 5 and tonumber(port) <= 65535 and #lease == 48 and
        #id <= 16 and tonumber(id) <= 9007199254740991
end

function Video.parse(command, decode)
    if type(command) ~= 'string' or #command > 4 * 1024 * 1024 then fail('Native video command is invalid.') end
    if type(decode) ~= 'function' then fail('Native video decoder is unavailable.') end
    local lines = {}
    for line in (command .. '\n'):gmatch('(.-)\n') do lines[#lines + 1] = line end
    if #lines < 6 or #lines > 10005 or lines[1] ~= 'FANSERVICE_VIDEO_1' then fail('Invalid native video command header.') end
    local nonce, generation, epoch, session = lines[2], tonumber(lines[3]), lines[4], lines[5]
    if not token(nonce) or not generation or generation < 0 or generation % 1 ~= 0 or
        not token(epoch) or session ~= 'native-video-' .. nonce then
        fail('Invalid native video command identity.')
    end
    local map, seen = {}, {}
    for index = 6, #lines do
        local encoded, url = lines[index]:match('^([^\t]+)\t([^\t]+)$')
        if not encoded or not url then fail('Invalid native video mapping.') end
        local ok, path = pcall(decode, encoded)
        if not ok or not absolute_path(path) then fail('Invalid native video path.') end
        if not relay_url(url) then fail('Invalid native video relay URL.') end
        local folded = path:gsub('\\', '/'):lower()
        if seen[folded] then fail('Duplicate native video path.') end
        seen[folded] = true; map[path] = url
    end
    if next(map) == nil then fail('Native video command has no media.') end
    return {nonce=nonce, generation=generation, epoch=epoch, session_id=session, map=map}
end

function Video.new(env)
    env = env or {}
    if type(env.arm) ~= 'function' or type(env.clear) ~= 'function' or type(env.status) ~= 'function' or
        type(env.decode) ~= 'function' then fail('Video session callbacks are incomplete.') end
    local pending, active, lastUsed, currentProfile
    local self = {}
    local function revoke()
        local had = active ~= nil
        pending, active = nil, nil
        if had then pcall(env.clear) end
    end
    function self:prepare(command, nonce, generation, epoch, profile)
        if active then fail('A native video session is already active.') end
        if type(profile) ~= 'string' or profile == '' then
            fail('Native video preparation identity is invalid.')
        end
        local parsed = Video.parse(command, env.decode)
        if parsed.nonce ~= nonce or parsed.generation ~= generation or parsed.epoch ~= epoch then
            fail('Stale native video command was retained.')
        end
        if parsed.session_id == lastUsed then fail('Native video session was already used.') end
        currentProfile = profile
        pending = {session_id=parsed.session_id, map=parsed.map}
        return parsed.session_id
    end
    function self:update(profile, gameplay)
        if currentProfile and currentProfile ~= profile then revoke() end
        currentProfile = profile
        if gameplay ~= nil and type(gameplay) ~= 'string' then revoke(); return nil end
        if gameplay == nil then
            if active or (pending and pending.key) then revoke() end
            return nil
        end
        if not pending and not active then return nil end
        local record = active or pending
        if record.key and record.key ~= gameplay then revoke(); return nil end
        record.key = record.key or gameplay
        if active then return active.session_id end
        return record.session_id
    end
    function self:activate()
        if active then return active.session_id end
        if not pending or not pending.key then return nil end
        local record = pending
        local ok, armed, detail = pcall(env.arm, record.session_id, record.map)
        lastUsed = record.session_id
        if not ok or armed ~= true then
            pending = nil; pcall(env.clear)
            if env.log then pcall(env.log, detail or armed or 'Native video decoder failed to arm.') end
            return nil, detail or armed
        end
        pending = nil; active = record
        return active.session_id
    end
    function self:clear() revoke() end
    function self:hasPending() return pending ~= nil end
    function self:serverNotice(value, now)
        if not active or type(value) ~= 'string' then return nil end
        local id, time, status = value:match('^(native%-video%-[%d%-]+)\n(%d+)\n(%l+)\n$')
        time = tonumber(time)
        if id == active.session_id and time ~= nil and time <= now and now - time <= 2 and
            (status == 'waiting' or status == 'saved' or status == 'reconnected') then return status end
    end
    function self:status() return env.status() end
    return self
end

return Video
