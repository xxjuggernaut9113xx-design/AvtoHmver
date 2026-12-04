local source = debug.getinfo(1, 'S').source:gsub('^@', ''):gsub('\\', '/')
local directory = assert(source:match('^(.*)/Scripts/main%.lua$'), 'Cannot locate v0.05 fanservice runtime.')
local BUILD = 'v0051-hotfix-public-a8f46896'
local function read(name, limit)
    local file = assert(io.open(directory .. '/' .. name, 'rb'))
    local data = file:read(limit + 1); file:close()
    assert(#data <= limit, 'Native runtime file exceeds its limit.')
    return data
end
assert(read('build-id.txt', 128):match('^%s*(.-)%s*$') == BUILD, 'Wrong native runtime build configuration.')
local origin = read('server-origin.txt', 2048):match('^%s*(.-)%s*$')
local scheme, host, port = origin:match('^(https?)://([A-Za-z0-9%.%-]+):?(%d*)$')
assert(scheme and not host:find('%.%.') and (port == '' or tonumber(port) >= 1 and tonumber(port) <= 65535), 'Invalid Server origin.')
assert(scheme == 'https' or host == '127.0.0.1' or host == 'localhost', 'Remote Server origins require HTTPS.')
local page = origin .. '/fanservice/'
local Guard = dofile(directory .. '/Scripts/menu_guard.lua')
local Companion = dofile(directory .. '/Scripts/companion.lua')
local javascript = read('Scripts/bridge.js', 65536) .. '\n' .. read('Scripts/native-controls.js', 65536)
local function text(value) return type(value) == 'string' and value or value:ToString() end
local function valid(value) return value and value:IsValid() end
local function quote(value)
    return '"' .. tostring(value):gsub('[%z\1-\31\\"]', function(c)
        if c == '\\' then return '\\\\' end
        if c == '"' then return '\\"' end
        return string.format('\\u%04x', c:byte())
    end) .. '"'
end
local function boolean(value) return value and 'true' or 'false' end
local function log(value) print('[FanserviceV005] ' .. value .. '\n') end
local checkedCefReady, cefFailure
FanserviceCefReady = nil
local cefLoader, cefProblem = package.loadlib(directory .. '/Native/fanservice-cef-ready.dll', 'luaopen_fanservice_cef_ready')
if cefLoader then
    local ok, result = pcall(cefLoader)
    if ok and type(FanserviceCefReady) == 'function' then checkedCefReady = FanserviceCefReady
    else cefFailure = tostring(result or 'CEF readiness module did not register.') end
else cefFailure = tostring(cefProblem) end
local lastCefState
local function cefReady()
    local ready, state = false, cefFailure or 'unavailable'
    if checkedCefReady then
        local ok, value, nativeState = pcall(checkedCefReady)
        if ok and type(value) == 'boolean' and type(nativeState) == 'string' then
            ready, state = value, nativeState
        else state = 'read failed: ' .. tostring(value) end
    end
    if state ~= lastCefState then log('CEF gate: ' .. state); lastCefState = state end
    return ready and state == 'running'
end
local generation, epoch, signature = 0, nil, nil
local base = tostring(os.time()) .. '-' .. tostring(math.random(1, 2147483647))
local owner, entry, browser, entryToken, lastClick, lastRequest
local savedPanelURL
local entryHTML, entryURL, entryReady, entryDeadline, entryLastLoad, panelDeadline, panelLastLoad
local initialCanvasPending, initialNavigationRetried
local lastFailure, lastGate
local failedMenu
local menuList
local playlistRequest
local startPlaylistNavigation = 'BndEvt__MainMenu_StartGameButton_K2Node_ComponentBoundEvent_0_OnButtonClickedEvent__DelegateSignature'
local selectPlaylistMode = 'BndEvt__GameModeCustomizationScreen_WIDGET_PlaylistModeButton_K2Node_ComponentBoundEvent_27_OnButtonClickedEvent__DelegateSignature'
local managePlaylist = 'BndEvt__GameModeCustomizationScreen_WIDGET_ManagePlaylistButton_K2Node_ComponentBoundEvent_37_OnButtonClickedEvent__DelegateSignature'
local function openOriginalPlaylist(reply)
    assert(not playlistRequest, 'Original Playlist navigation is already pending.')
    assert(owner and Guard.evaluate(owner), 'Original main menu is no longer available.')
    local start = owner.StartGameButton
    assert(valid(start) and start:IsVisible() == true, 'Original StartGameButton is unavailable.')
    owner[startPlaylistNavigation](owner)
    playlistRequest = {reply = reply, deadline = os.time() + 5}
end
local function pollOriginalPlaylist()
    local request = playlistRequest
    if not request then return end
    if os.time() >= request.deadline then
        playlistRequest = nil
        log('Original Playlist navigation timed out.')
        request.reply('{"ok":false,"error":"Original Playlist screen did not become available."}')
        return
    end
    local screen = FindFirstOf('GameModeCustomizationScreen_WIDGET_C')
    if not valid(screen) or not screen:IsInViewport() or not screen:IsVisible() then return end
    if not request.selected then
        local mode = screen.PlaylistModeButton
        if not valid(mode) or not mode:IsVisible() then return end
        local ok, problem = pcall(function() screen[selectPlaylistMode](screen) end)
        if not ok then
            playlistRequest = nil
            request.reply('{"ok":false,"error":' .. quote(tostring(problem)) .. '}')
            return
        end
        request.selected = true
    end
    local manage = screen.ManagePlaylistButton
    if not valid(manage) or not manage:IsVisible() then return end
    playlistRequest = nil
    local ok, problem = pcall(function()
        screen[managePlaylist](screen)
        local manager = FindFirstOf('SongManager_WIDGET_C')
        assert(valid(manager) and manager:IsInViewport() and manager:IsVisible(), 'Original Playlist did not become visible.')
    end)
    if ok then
        log('Original Playlist track selection opened.')
        request.reply('{"ok":true,"opened":true}')
    else
        log('Original Playlist navigation failed: ' .. tostring(problem))
        request.reply('{"ok":false,"error":' .. quote(tostring(problem)) .. '}')
    end
end
local function entryDocumentURL(html)
    html = html or entryHTML:gsub('ENTRY_TOKEN', entryToken)
    return 'data:text/html;charset=utf-8,' .. html:gsub('.', function(c) return string.format('%%%02X', c:byte()) end)
end
local function placeEntry(inPanel)
    assert(valid(entry) and valid(owner), 'Fanservice menu entry is unavailable.')
    entry:RemoveFromParent()
    if inPanel then
        local slot = owner.WidgetTree.RootWidget:AddChildToCanvas(entry)
        assert(valid(slot), 'Original menu root is not a supported canvas.')
        slot:SetAnchors({Minimum={X=1,Y=0},Maximum={X=1,Y=0}})
        slot:SetOffsets({Left=-365,Top=35,Right=335,Bottom=66})
        slot:SetZOrder(220)
    else
        assert(valid(menuList), 'Original main-menu list is unavailable.')
        local slot = menuList:AddChildToVerticalBox(entry)
        assert(valid(slot), 'Original main-menu list rejected the entry.')
        slot:SetSize({SizeRule=1,Value=1})
        slot:SetPadding({Left=0,Top=0,Right=0,Bottom=0})
        slot:SetHorizontalAlignment(0)
        slot:SetVerticalAlignment(0)
    end
    lastClick = 0
    entryReady, entryDeadline, entryLastLoad = false, os.time() + 30, os.time()
    entryToken = entryToken .. '-1'
    entryURL = entryDocumentURL()
    entry:LoadURL(entryURL, '', false)
end
local profileChanged = false
local video, videoKey, videoSequence, leftMenu, lastVideoState, videoHud = nil, nil, 0, false, nil, nil
local videoNotice, videoNoticeKind, videoNoticeFailed
local function removeVideoNotice()
    local previous = videoNotice
    videoNotice, videoNoticeKind = nil, nil
    if valid(previous) then previous:RemoveFromParent() end
end
local function stopVideo()
    videoKey, leftMenu, lastVideoState, videoHud = nil, false, nil, nil
    if video then video:clear() end
    videoNoticeFailed = nil
    pcall(removeVideoNotice)
end
local broker = Companion.new({directory=directory, quote=quote, prepareVideo=function(command, nonce, revision, commandEpoch)
    assert(video and signature, 'Native video decoder is unavailable.')
    return video:prepare(command, nonce, revision, commandEpoch, signature)
end})

local function renew()
    generation = generation + 1
    epoch = base .. '-' .. tostring(generation)
end
renew()
local function closePanel(reason)
    playlistRequest = nil
    broker:cancel(reason or 'Fanservice panel closed.')
    if valid(browser) then
        browser:ExecuteJavascript('globalThis.FanserviceNativeTransport && globalThis.FanserviceNativeTransport.revoke()')
        browser:RemoveFromParent()
    end
    browser, lastRequest, panelDeadline, panelLastLoad, savedPanelURL = nil, 0, nil, nil, nil
    if valid(entry) and valid(owner) and valid(menuList) and not initialCanvasPending then placeEntry(false) end
    renew()
end
local function detach(reason)
    closePanel(reason)
    if valid(entry) then entry:RemoveFromParent() end
    entry, owner, entryToken, lastClick, menuList = nil, nil, nil, 0, nil
    entryHTML, entryURL, entryReady, entryDeadline, entryLastLoad = nil, nil, nil, nil, nil
    initialCanvasPending, initialNavigationRetried = nil, nil
end
local function context()
    local instance = FindFirstOf('BP_CHGameInstance_C')
    assert(valid(instance), 'Original game instance is unavailable.')
    local store, save = instance['CHPack StoreController'], instance.CurrentSave
    assert(valid(store) and valid(save), 'Original profile is unavailable.')
    local slot, user = text(instance.SaveSlotName), instance.UserIndex
    assert(#slot > 0 and #slot <= 512 and not slot:find('[%z\1-\31]') and type(user) == 'number' and user >= 0 and user % 1 == 0, 'Invalid original profile identity.')
    local identity = slot .. ':' .. tostring(user) .. ':' .. tostring(store:GetAddress()) .. ':' .. tostring(save:GetAddress())
    local json = '{"build_id":' .. quote(BUILD) .. ',"slot":' .. quote(slot) .. ',"user_index":' .. tostring(user)
        .. ',"save_address":' .. quote(tostring(save:GetAddress())) .. ',"store_address":' .. quote(tostring(store:GetAddress())) .. '}'
    return store, json, identity
end
local function catalog(store)
    local packs, count = {}, 0
    local infos = store:GetAllPackInfos()
    assert(#infos <= 10000, 'Native pack catalog exceeds its limit.')
    local function append(item)
        if type(item) == 'userdata' then
            local ok, value = pcall(function() return item:get() end)
            if ok and value ~= nil then item = value end
        end
        local name = text(item.PackName)
        if name:sub(1, 11) ~= 'fanservice-' then return end
        assert(#name <= 240 and not name:find('[%z\1-\31]'), 'Invalid native pack identity.')
        local cost, members = item.UnlockCost, item.TotalMediaCount
        assert(type(cost) == 'number' and cost >= 0 and cost % 1 == 0 and type(members) == 'number' and members >= 0 and members % 1 == 0, 'Invalid native pack counters.')
        count = count + 1
        packs[count] = '{"id":' .. quote(name) .. ',"name":' .. quote(text(item.Title))
            .. ',"description":' .. quote(text(item.Description)) .. ',"unlock_cost":' .. tostring(cost)
            .. ',"media_count":' .. tostring(members) .. ',"owned":' .. boolean(store:IsPackUnlocked(name))
            .. ',"enabled":' .. boolean(store:IsPackEnabled(name)) .. '}'
    end
    if type(infos) == 'table' then
        for _, item in ipairs(infos) do append(item) end
    else infos:ForEach(function(_, parameter) append(parameter:get()) end) end
    return '{"unlock_points":' .. tostring(store:GetUnlockPoints()) .. ',"packs":[' .. table.concat(packs, ',') .. ']}'
end
local function widget(menu, offsets, z, initialURL)
    assert(cefReady(), 'Native browser startup is not ready.')
    local factory = StaticFindObject('/Script/Engine.Default__GameplayStatics')
    local class = StaticFindObject('/Script/WebView.WebViewWidget')
    assert(valid(factory) and valid(class), 'Native browser factory is unavailable.')
    local child = factory:SpawnObject(class, menu.WidgetTree)
    assert(valid(child), 'Native browser construction failed.')
    child.urlInitial = initialURL
    child:SetVisibility(0)
    local ok, problem = pcall(function()
        local slot = menu.WidgetTree.RootWidget:AddChildToCanvas(child)
        assert(valid(slot), 'Original menu root is not a supported canvas.')
        slot:SetAnchors(offsets.anchors)
        slot:SetOffsets(offsets.margin)
        slot:SetZOrder(z)
    end)
    if not ok then child:RemoveFromParent(); error(problem) end
    return child
end
local function attach(menu)
    owner, lastClick = menu, 0
    menuList = menu.StartGameButton:GetParent()
    assert(valid(menuList) and menuList:GetClass():GetFullName() == 'Class /Script/UMG.VerticalBox', 'Original main-menu list is not a supported vertical box.')
    entryToken = epoch .. '-' .. tostring(menu:GetAddress())
    entryHTML = '<!doctype html><title>FANSERVICE_ENTRY_READY:' .. entryToken .. '</title><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}body{display:flex;margin:0;background:#000;color:#fff}button{flex:1;height:100%;background:#000;color:#fff;border:0;font:900 19px "Arial Black",Arial,sans-serif;text-transform:uppercase;cursor:pointer}button:hover{background:#fff;color:#000}button:focus-visible{outline:3px solid #59cfff;outline-offset:-4px}</style><button>Fanservice</button><button id="saved">Saved videos</button><script>let n=0;for(const button of document.querySelectorAll("button"))button.onclick=()=>{document.title="FANSERVICE_ENTRY:' .. entryToken .. ':"+(++n)+(button.id?":saved":"")};</script>'
    entryHTML = entryHTML:gsub(entryToken:gsub('%-', '%%-'), 'ENTRY_TOKEN')
    entryURL = entryDocumentURL()
    entry = widget(menu, {anchors={Minimum={X=1,Y=0},Maximum={X=1,Y=0}},margin={Left=-365,Top=35,Right=335,Bottom=66}}, 220, entryURL)
    initialCanvasPending, initialNavigationRetried = true, false
    entryReady, entryDeadline, entryLastLoad = false, os.time() + 30, os.time()
    log('Fanservice entry is loading after age-screen dismissal.')
end
local function openPanel(saved)
    assert(owner and Guard.evaluate(owner), 'Original main menu is no longer available.')
    renew()
    if saved then
        savedPanelURL = entryDocumentURL('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Saved videos ' .. epoch .. '</title><style>body{background:#090909;color:white;margin:0;padding:24px;border:2px solid white;min-height:100vh;box-sizing:border-box;font:18px Arial,sans-serif}select,button{background:#111;color:white;border:1px solid #ddd;font:inherit;padding:10px;margin:4px}button:disabled{opacity:.4}</style><main id="saved-videos"><h1>Saved videos</h1><p id="saved-status" role="status">Reading saved packs…</p><label>Pack <select id="saved-packs" disabled></select></label><button id="saved-prepare" disabled>Prepare next round</button></main>')
    end
    local url = savedPanelURL or page
    browser = widget(owner, {anchors={Minimum={X=0,Y=0},Maximum={X=1,Y=1}},margin={Left=95,Top=105,Right=25,Bottom=25}}, 210, url)
    browser:LoadURL(url, '', false)
    panelDeadline, panelLastLoad = os.time() + 30, os.time()
    placeEntry(true)
    lastRequest = 0
    log('Independent fanservice panel opened; original Import controls unchanged.')
end
local function pollEntry()
    local title = text(entry:GetTitle())
    if not entryReady then
        if title == 'FANSERVICE_ENTRY_READY:' .. entryToken then
            if initialCanvasPending then
                initialCanvasPending = false
                placeEntry(false)
                log('Fanservice entry joined the original main-menu list.')
                return
            end
            entryReady = true
            entry:ExecuteJavascript('document.querySelector("button").textContent="' .. (browser and 'Back' or 'Fanservice') .. '";document.querySelector("#saved").hidden=' .. boolean(browser ~= nil))
            log('Independent entry document handshake verified.')
        else
            assert(os.time() <= entryDeadline, 'Native entry document did not become ready.')
            if os.time() - entryLastLoad >= 3 and (not initialCanvasPending or not initialNavigationRetried) then
                if initialCanvasPending then
                    initialNavigationRetried = true
                    log('Retrying the initial Fanservice entry navigation in its original slot.')
                end
                entryLastLoad = os.time(); entry:LoadURL(entryURL, '', false)
            end
            return
        end
    end
    local token, click, action = title:match('^FANSERVICE_ENTRY:([%d%-]+):(%d+)(.*)$')
    click = tonumber(click)
    if token == entryToken and click and click > lastClick and click <= 2147483647 and (action == '' or action == ':saved') then
        lastClick = click
        if browser then closePanel() else openPanel(action == ':saved') end
    end
end
local function pollPanel(store)
    if not browser then return end
    assert(valid(browser), 'Fanservice browser was released.')
    local url = text(browser:GetUrl())
    local function currentDocument(candidate)
        if savedPanelURL then return candidate == savedPanelURL end
        return candidate:sub(1, #page) == page
    end
    if url == '' or url == 'about:blank' then
        assert(os.time() <= panelDeadline, 'Fanservice panel did not become ready.')
        if os.time() - panelLastLoad >= 3 then panelLastLoad = os.time(); browser:LoadURL(savedPanelURL or page, '', false) end
        return
    end
    if not currentDocument(url) then closePanel('Fanservice panel navigated away.'); return end
    browser:ExecuteJavascript('globalThis.__fanserviceNativeEpoch=' .. quote(epoch)
        .. ';globalThis.__fanserviceNativeVideo=' .. tostring(video ~= nil)
        .. ';globalThis.__fanserviceNativeSaved=' .. tostring(savedPanelURL ~= nil) .. ';' .. javascript)
    local title = text(browser:GetTitle())
    if #title > 65536 then return end
    local requestEpoch, id, action, encoded = title:match('^FANSERVICE_RPC:([%d%-]+):(%d+):([a-z]+):(.*)$')
    id = tonumber(id)
    if requestEpoch ~= epoch or not id or id <= lastRequest or id > 2147483647 then return end
    lastRequest = id
    local target, snapshot = browser, epoch
    local function reply(payload)
        if browser == target and epoch == snapshot and valid(target) and currentDocument(text(target:GetUrl())) then
            target:ExecuteJavascript('globalThis.FanserviceNativeTransport && globalThis.FanserviceNativeTransport.receive(' .. tostring(id) .. ',' .. payload .. ')')
        end
    end
    local ok, problem = pcall(function()
        if savedPanelURL and action ~= 'companionread' and action ~= 'videoprepare' then
            error('This action is unavailable in Saved videos.')
        elseif action == 'state' and encoded == '' then reply('{"ok":true,"state":' .. catalog(store) .. '}')
        elseif action == 'musicprepare' then error('Deliver music to the original Playlist from this v0.05 panel.')
        elseif action == 'openplaylist' then
            assert(Companion.decode(encoded) == '{}', 'Invalid original Playlist request.')
            openOriginalPlaylist(reply)
        elseif action == 'videoprepare' then
            assert(video, 'Native video decoder is unavailable.')
            broker:request(action, encoded, reply, true)
        else broker:request(action, encoded, reply) end
    end)
    if not ok then reply('{"ok":false,"error":' .. quote(tostring(problem)) .. '}') end
end
local function startVideo(store, profile, identity)
    if not video or videoKey or not video:hasPending() then return end
    if profileChanged or signature ~= identity then stopVideo(); return end
    videoSequence = videoSequence + 1
    local key = tostring(videoSequence)
    local candidate = video:update(identity, key)
    if not candidate then stopVideo(); return end
    -- The companion must see the session before any decoder worker can open a URL.
    broker:update(profile, catalog(store), generation, epoch, candidate)
    if video:activate() then videoKey = key
    else broker:update(profile, catalog(store), generation, epoch) end
end
local function pollVideoHud(allowed, store, profile, identity)
    if not video or (not videoKey and not video:hasPending()) or allowed then return end
    -- The original gameplay graph adds this owned widget after StartNewSession.
    -- The native call can bypass the reflected progression callback.
    local manager = FindFirstOf('BP_GlobalManager_C')
    local hud = valid(manager) and manager.UIManager
    local address = valid(hud) and hud:IsInViewport() == true and hud:GetAddress() or nil
    if videoHud and videoHud ~= address then stopVideo(); return end
    if not address then return end
    if not videoKey then startVideo(store, profile, identity) end
    if videoKey then videoHud = address; return hud end
end

-- The pinned native ECropMode value, and margins on all four edges when
-- the imported video and viewport have the same aspect ratio.
local scaleToFit, importedVideoScale = 2, 0.90
local importedLayout, layoutGateReady, layoutFailed
local function nearInset(value) return math.abs(value - importedVideoScale) < 0.0001 end
local function isCentered(pivot) return pivot.X == 0.5 and pivot.Y == 0.5 end

local function restoreImportedVideoLayout()
    local prior = importedLayout
    importedLayout = nil
    if not prior then return end
    if valid(prior.widget) then
        local current = prior.widget.RenderTransform.Scale
        if nearInset(current.X) and nearInset(current.Y) then prior.widget:SetRenderScale(prior.scale) end
        if isCentered(prior.widget.RenderTransformPivot) and not isCentered(prior.pivot) then
            prior.widget:SetRenderTransformPivot(prior.pivot)
        end
    end
    if valid(prior.controller) then
        local controller = prior.controller
        if controller.CropModePreference == scaleToFit then controller:SetCropMode(prior.crop) end
        if not controller.bEnableSingleLayoutBackdropFill and prior.backdrop then
            controller:SetSingleLayoutBackdropEnabled(true)
        end
    end
end

local function updateImportedVideoLayout(allowed)
    if allowed then
        layoutGateReady, layoutFailed = true, nil
        restoreImportedVideoLayout()
        return
    end
    if not layoutGateReady or layoutFailed then return end
    local manager = FindFirstOf('BP_GlobalManager_C')
    local hud = valid(manager) and manager.UIManager
    local controller = valid(hud) and hud:IsInViewport() and manager.MediaPlaybackManager
    local widget = valid(controller) and controller.BoundScaleBox
    local path = valid(widget) and controller:IsCurrentMediaStreamedVideo() and controller.StreamingLastVideoPath
    local imported = path and text(path):gsub('\\', '/'):lower():match('/cockhero/extracted/fanservice%-[a-z0-9%-]+/media/[^/]+$')
    local visibility = imported and widget:GetVisibility()
    if not imported or visibility == 1 or visibility == 2 then restoreImportedVideoLayout(); return end
    if importedLayout and (not valid(importedLayout.controller) or not valid(importedLayout.widget) or
        importedLayout.controller:GetAddress() ~= controller:GetAddress() or
        importedLayout.widget:GetAddress() ~= widget:GetAddress()) then restoreImportedVideoLayout() end
    if not importedLayout then
        local oldScale = widget.RenderTransform.Scale
        local oldPivot = widget.RenderTransformPivot
        importedLayout = {widget=widget, controller=controller, crop=controller.CropModePreference,
            backdrop=controller.bEnableSingleLayoutBackdropFill, scale={X=oldScale.X,Y=oldScale.Y},
            pivot={X=oldPivot.X,Y=oldPivot.Y}}
    end
    if controller.CropModePreference ~= scaleToFit then controller:SetCropMode(scaleToFit) end
    if controller.bEnableSingleLayoutBackdropFill then controller:SetSingleLayoutBackdropEnabled(false) end
    if not isCentered(widget.RenderTransformPivot) then widget:SetRenderTransformPivot({X=0.5,Y=0.5}) end
    local current = widget.RenderTransform.Scale
    if not nearInset(current.X) or not nearInset(current.Y) then
        widget:SetRenderScale({X=importedVideoScale,Y=importedVideoScale})
    end
end

local videoNoticeText = {
    waiting='Waiting for Server video…',
    saved='Playing saved snapshot',
    reconnected='Server video restored',
}
local function updateVideoNotice(hud)
    local ok, value = pcall(read, '.fanservice-video-status', 256)
    local kind = hud and ok and video:serverNotice(value, os.time()) or nil
    if kind == videoNoticeKind then return end
    removeVideoNotice()
    if not kind or videoNoticeFailed then return end
    local tree = hud.WidgetTree
    local root = valid(tree) and tree.RootWidget
    assert(valid(root) and root:GetClass():GetFullName() == 'Class /Script/UMG.CanvasPanel', 'Gameplay HUD canvas unavailable.')
    local factory = StaticFindObject('/Script/Engine.Default__GameplayStatics')
    local class = StaticFindObject('/Script/UMG.TextBlock')
    local textLibrary = StaticFindObject('/Script/Engine.Default__KismetTextLibrary')
    assert(valid(factory) and valid(class) and valid(textLibrary), 'Gameplay text widget unavailable.')
    local label = factory:SpawnObject(class, tree)
    assert(valid(label), 'Gameplay text widget could not be constructed.')
    videoNotice = label
    label:SetText(textLibrary:Conv_StringToText(videoNoticeText[kind]))
    label:SetShadowOffset({X=1,Y=1})
    label:SetShadowColorAndOpacity({R=0,G=0,B=0,A=1})
    label:SetVisibility(3)
    local slot = root:AddChildToCanvas(label)
    assert(valid(slot), 'Gameplay HUD rejected the video notice.')
    slot:SetAnchors({Minimum={X=0.5,Y=0},Maximum={X=0.5,Y=0}})
    slot:SetAlignment({X=0.5,Y=0})
    slot:SetPosition({X=0,Y=28})
    slot:SetAutoSize(true)
    slot:SetZOrder(205)
    videoNoticeKind = kind
    log('Native Server video notice displayed: ' .. kind)
end
LoopInGameThreadWithDelay(500, function()
    local ok, problem = pcall(function()
        local store, profile, identity = context()
        if signature ~= identity or profileChanged then
            stopVideo()
            layoutGateReady, layoutFailed = nil, nil
            pcall(restoreImportedVideoLayout)
            detach('Original profile changed. Pending work was discarded.')
            signature = identity
            failedMenu = nil
            profileChanged = false
        end
        pollOriginalPlaylist()
        local menu = FindFirstOf('MainMenu_C')
        local allowed, reason = Guard.evaluate(menu)
        if videoKey then
            if not allowed then leftMenu = true
            elseif leftMenu then stopVideo() end
        end
        if reason ~= lastGate then log('Menu gate: ' .. tostring(reason)); lastGate = reason end
        -- The original Start Game handler can hide the main menu before the
        -- customization widget finishes entering the viewport.
        if playlistRequest and not allowed then return end
        if owner and (not allowed or not valid(owner) or menu:GetAddress() ~= owner:GetAddress()) then detach('Original menu closed.') end
        if allowed and not entry and failedMenu ~= menu:GetAddress() and cefReady() then
            failedMenu = menu:GetAddress()
            attach(menu)
            failedMenu = nil
        end
        if entry then pollEntry(); pollPanel(store) end
        local hud = pollVideoHud(allowed, store, profile, identity)
        local layoutOk, layoutProblem = pcall(updateImportedVideoLayout, allowed)
        if not layoutOk and not layoutFailed then
            layoutFailed = true
            pcall(restoreImportedVideoLayout)
            log('Imported video layout unavailable: ' .. tostring(layoutProblem))
        end
        local activeVideo = video and video:update(identity, videoKey)
        broker:update(profile, catalog(store), generation, epoch, activeVideo)
        if activeVideo then
            local state = video:status()
            if state ~= lastVideoState then log('Native video decoder: ' .. tostring(state)); lastVideoState = state end
            local noticeOk, noticeProblem = pcall(updateVideoNotice, hud)
            if not noticeOk and not videoNoticeFailed then
                videoNoticeFailed = true
                pcall(removeVideoNotice)
                log('Native Server video notice unavailable: ' .. tostring(noticeProblem))
            end
        end
        lastFailure = nil
    end)
    if not ok and tostring(problem) ~= lastFailure then
        lastFailure = tostring(problem)
        if valid(owner) then failedMenu = owner:GetAddress() end
        pcall(stopVideo)
        pcall(restoreImportedVideoLayout)
        pcall(detach, 'Native context is unavailable.')
        log('Adapter stopped its UI: ' .. lastFailure)
    end
end)
for _, event in ipairs({'Init', 'ReloadSave'}) do
    RegisterHook('/Script/CockHero.CHPackStoreController:' .. event, function()
        profileChanged = true
        stopVideo()
        pcall(restoreImportedVideoLayout)
    end)
end

local function setupVideo()
    local load = package.loadlib(directory .. '/Native/fanservice-video-decoder.dll', 'luaopen_fanservice_video_decoder')
    if not load then return end
    FanserviceVideoArm, FanserviceVideoClear, FanserviceVideoStatus = nil, nil, nil
    local reason = load()
    assert(type(FanserviceVideoArm) == 'function' and type(FanserviceVideoClear) == 'function'
        and type(FanserviceVideoStatus) == 'function', tostring(reason or 'Decoder module failed to register.'))
    local session = dofile(directory .. '/Scripts/video_session.lua').new({
        arm=FanserviceVideoArm, clear=FanserviceVideoClear, status=FanserviceVideoStatus, decode=Companion.decode, log=log,
    })
    local function currentProgression(parameter)
        local instance = FindFirstOf('BP_CHGameInstance_C')
        local manager = valid(instance) and instance.ProgressionManager
        local source = parameter:get()
        return valid(manager) and valid(source) and manager:GetAddress() == source:GetAddress()
    end
    local function onStart(parameter)
        if video ~= session then return end
        local ok, problem = pcall(function()
            if not currentProgression(parameter) then return end
            startVideo(context())
        end)
        if not ok then stopVideo(); log('Native video session could not start: ' .. tostring(problem)) end
    end
    local function onEnd(parameter)
        if video ~= session or not videoKey then return end
        local ok, problem = pcall(function()
            if not currentProgression(parameter) then return end
            stopVideo()
            local store, profile = context()
            broker:update(profile, catalog(store), generation, epoch)
        end)
        if not ok then stopVideo(); log('Native video session could not publish its end: ' .. tostring(problem)) end
    end
    RegisterHook('/Script/CockHero.ProgressionManager:StartNewSession', onStart)
    RegisterHook('/Script/CockHero.ProgressionManager:EndSession', onEnd)
    video = session
    log('Native video decoder and progression session hooks ready.')
end
local videoSetup, videoProblem = pcall(setupVideo)
if not videoSetup then log('Native video setup unavailable: ' .. tostring(videoProblem)) end
log('Experimental v0.05 independent-menu adapter loaded. Native Unlocks remains authoritative.')
