-- Read-only probe for a disposable v0.05.1 Hotfix Public fixture. Mount as
-- a sibling of FanserviceV005. No native settings, files, or media are changed.
local source = debug.getinfo(1, 'S').source:sub(2):gsub('\\', '/')
local mods = assert(source:match('^(.*)/[^/]+/Scripts/[^/]+$'))
local guard = dofile(mods .. '/FanserviceV005/Scripts/menu_guard.lua')
local ready, deadline, previous = false, nil, nil
local slate
local textureSequence, previousResource = {}, {}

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
    local scale = field(field(object, 'RenderTransform'), 'Scale')
    return ('%s@%s visibility=%s opacity=%s desiredSize=%sx%s bounds=%s renderScale=%sx%s'):format(text(name(object)), text(name(parent)),
        text(call(object, 'GetVisibility')), text(call(object, 'GetRenderOpacity')),
        text(field(size, 'X')), text(field(size, 'Y')), bounds(object),
        text(field(scale, 'X')), text(field(scale, 'Y')))
end

local function mediaSource(controller)
    if call(controller, 'IsCurrentMediaStreamedVideo') ~= true then return 'other' end
    local path = text(field(controller, 'StreamingLastVideoPath')):gsub('\\', '/'):lower()
    if path == '?' or path == '' then return 'video-path-unavailable' end
    return path:find('/extracted/fanservice-', 1, true) and 'fanservice-video' or 'original-video'
end

local function brushResource(image)
    return field(field(image, 'Brush'), 'ResourceObject')
end

local function presentedTexture(label, controller, image)
    local resource = brushResource(image)
    if not valid(resource) then previousResource[label] = nil; return 'unavailable' end
    local address = call(resource, 'GetAddress')
    if not address then return 'unavailable' end
    local displayedStatic = address == call(field(controller, 'StaticImageTexture'), 'GetAddress')
    local displayedPending = address == call(field(controller, 'PendingStaticTexture'), 'GetAddress')
    if previousResource[label] ~= address then
        previousResource[label] = address
        textureSequence[label] = (textureSequence[label] or 0) + 1
    end
    local kind = 'other'
    if displayedStatic and displayedPending then kind = 'static-and-pending'
    elseif displayedStatic then kind = 'static'
    elseif displayedPending then kind = 'pending' end
    return ('%s#%d %sx%s'):format(kind, textureSequence[label],
        text(call(resource, 'Blueprint_GetSizeX')), text(call(resource, 'Blueprint_GetSizeY')))
end

local function slotTextures(label, controller, backdrop)
    local slots = field(controller, 'SlotWidgetsArray')
    if not slots then return 'unavailable' end
    local entries = {}
    local backdropAddress = call(brushResource(backdrop), 'GetAddress')
    local ok = pcall(function()
        slots:ForEach(function(index, parameter)
            if #entries >= 8 then return end
            local image = parameter:get()
            if not valid(image) then return end
            local slotLabel = label .. ' slot ' .. tostring(index)
            local sharesBackdrop = backdropAddress ~= nil and backdropAddress == call(brushResource(image), 'GetAddress')
            entries[#entries + 1] = ('%s visibility=%s texture=%s sharesBackdrop=%s'):format(tostring(index),
                text(call(image, 'GetVisibility')), presentedTexture(slotLabel, controller, image), tostring(sharesBackdrop))
        end)
    end)
    if not ok or #entries == 0 then return 'unavailable' end
    return table.concat(entries, '; ')
end

local function describe(label, controller)
    if not valid(controller) then return label .. ': unavailable' end
    local scaleBox = field(controller, 'BoundScaleBox')
    local foreground = field(controller, 'BoundWidget')
    local backdrop = field(controller, 'BoundBackdropWidget')
    return ('%s: type=%s source=%s presentedTexture=%s mode=%s fill=%s crop=%s backdropFill=%s stretch=%s scale=[%s] foreground=[%s] backdrop=[%s] blur=[%s] slots=[%s] backdropTexture=[%s]')
        :format(label, text(name(call(controller, 'GetClass'))), mediaSource(controller),
            presentedTexture(label, controller, foreground),
            text(call(controller, 'GetPlaybackMode')),
            text(field(controller, 'CurrentSlotFillMode')), text(field(controller, 'CropModePreference')),
            text(field(controller, 'bEnableSingleLayoutBackdropFill')), text(field(scaleBox, 'Stretch')),
            widget(scaleBox), widget(foreground), widget(backdrop), widget(field(controller, 'BoundBackdropBlur')),
            slotTextures(label, controller, backdrop), presentedTexture(label .. ' backdrop', controller, backdrop))
end

LoopInGameThreadWithDelay(500, function()
    if not ready then
        ready = guard.evaluate(FindFirstOf('MainMenu_C')) == true
        if not ready then return end
    end
    local manager = FindFirstOf('BP_GlobalManager_C')
    local hud = valid(manager) and field(manager, 'UIManager')
    if call(hud, 'IsInViewport') ~= true then
        if deadline then
            deadline, previous = nil, nil
            textureSequence, previousResource = {}, {}
        end
        return
    end
    -- A later round may begin long after the initial menu cleared the age guard.
    local now = os.time()
    deadline = deadline or now + 300
    if now > deadline then return end
    if not valid(slate) then slate = StaticFindObject('/Script/UMG.Default__SlateBlueprintLibrary') end
    local record = 'HUD bounds=' .. bounds(hud) .. '\n'
        .. describe('foreground', field(manager, 'MediaPlaybackManager')) .. '\n'
        .. describe('original background', field(manager, 'BackgroundVideoManager'))
    if record ~= previous then
        previous = record
        print('[FanserviceLayoutProbe] ' .. record .. '\n')
    end
end)
