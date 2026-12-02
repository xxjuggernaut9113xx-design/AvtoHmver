-- Read-only probe for a disposable v0.05.1 Hotfix Public fixture. Mount as
-- a sibling of FanserviceV005. No native settings, files, or media are changed.
local source = debug.getinfo(1, 'S').source:sub(2):gsub('\\', '/')
local mods = assert(source:match('^(.*)/[^/]+/Scripts/[^/]+$'))
local guard = dofile(mods .. '/FanserviceV005/Scripts/menu_guard.lua')
local ready, expired, deadline, previous = false, false, nil, nil
local slate

local function valid(value)
    local ok, result = pcall(function() return value:IsValid() end)
    return ok and result == true
end

local function field(object, key)
    local ok, value = pcall(function() return object[key] end)
    if ok then return value end
end

local function call(object, key)
    local ok, value = pcall(function() return object[key](object) end)
    if ok then return value end
end

local function name(object)
    if valid(object) then return call(object, 'GetFullName') end
end

local function text(value)
    if type(value) == 'string' then return value end
    if type(value) == 'boolean' or type(value) == 'number' then return tostring(value) end
    local stringValue = call(value, 'ToString')
    return type(stringValue) == 'string' and stringValue or '?'
end

local function bounds(object)
    if not valid(slate) then return 'unavailable' end
    local ok, result = pcall(function()
        local geometry = object:GetCachedGeometry()
        local size = slate:GetAbsoluteSize(geometry)
        local position = slate:LocalToAbsolute(geometry, slate:GetLocalTopLeft(geometry))
        if size.X > 0 and size.Y > 0 then
            return ('%.0f,%.0f %.0fx%.0f'):format(position.X, position.Y, size.X, size.Y)
        end
    end)
    return ok and result or 'unavailable'
end

local function widget(object)
    if not valid(object) then return 'unavailable' end
    local parent = call(object, 'GetParent')
    local size = call(object, 'GetDesiredSize')
    return ('%s@%s visibility=%s opacity=%s desiredSize=%sx%s bounds=%s'):format(text(name(object)), text(name(parent)),
        text(call(object, 'GetVisibility')), text(call(object, 'GetRenderOpacity')),
        text(field(size, 'X')), text(field(size, 'Y')), bounds(object))
end

local function mediaSource(controller)
    if call(controller, 'IsCurrentMediaStreamedVideo') ~= true then return 'other' end
    local path = text(field(controller, 'StreamingLastVideoPath')):gsub('\\', '/'):lower()
    if path == '?' or path == '' then return 'video-path-unavailable' end
    return path:find('/extracted/fanservice-', 1, true) and 'fanservice-video' or 'original-video'
end

local function presentedTexture(controller)
    local image = field(controller, 'BoundWidget')
    local brush = field(image, 'Brush')
    local resource = field(brush, 'ResourceObject')
    if not valid(resource) then return 'unavailable' end
    local address = call(resource, 'GetAddress')
    if not address then return 'unavailable' end
    local displayedStatic = address == call(field(controller, 'StaticImageTexture'), 'GetAddress')
    local displayedPending = address == call(field(controller, 'PendingStaticTexture'), 'GetAddress')
    if displayedStatic and displayedPending then return 'static-and-pending' end
    if displayedStatic then return 'static' end
    if displayedPending then return 'pending' end
    return 'other'
end

local function describe(label, controller)
    if not valid(controller) then return label .. ': unavailable' end
    local scaleBox = field(controller, 'BoundScaleBox')
    return ('%s: type=%s source=%s presentedTexture=%s mode=%s fill=%s crop=%s backdropFill=%s stretch=%s scale=[%s] foreground=[%s] backdrop=[%s] blur=[%s]')
        :format(label, text(name(call(controller, 'GetClass'))), mediaSource(controller),
            presentedTexture(controller),
            text(call(controller, 'GetPlaybackMode')),
            text(field(controller, 'CurrentSlotFillMode')), text(field(controller, 'CropModePreference')),
            text(field(controller, 'bEnableSingleLayoutBackdropFill')), text(field(scaleBox, 'Stretch')),
            widget(scaleBox), widget(field(controller, 'BoundWidget')),
            widget(field(controller, 'BoundBackdropWidget')), widget(field(controller, 'BoundBackdropBlur')))
end

LoopInGameThreadWithDelay(500, function()
    if expired then return end
    if not ready then
        ready = guard.evaluate(FindFirstOf('MainMenu_C')) == true
        if not ready then return end
        deadline = os.time() + 300
    end
    if os.time() > deadline then expired = true; return end
    local manager = FindFirstOf('BP_GlobalManager_C')
    if not valid(manager) then return end
    local hud = field(manager, 'UIManager')
    if call(hud, 'IsInViewport') ~= true then return end
    if not valid(slate) then slate = StaticFindObject('/Script/UMG.Default__SlateBlueprintLibrary') end
    local record = 'HUD bounds=' .. bounds(hud) .. '\n'
        .. describe('foreground', field(manager, 'MediaPlaybackManager')) .. '\n'
        .. describe('original background', field(manager, 'BackgroundVideoManager'))
    if record ~= previous then
        previous = record
        print('[FanserviceLayoutProbe] ' .. record .. '\n')
    end
end)
