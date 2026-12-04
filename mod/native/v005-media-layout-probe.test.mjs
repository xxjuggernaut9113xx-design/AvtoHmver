import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lua, lauxlib, lualib, to_luastring, to_jsstring} from 'fengari';

test('native layout sampling waits for the age gate and distinguishes foreground and original background', () => {
  const probe = readFileSync(new URL('../probes/v005-media-layout.lua', import.meta.url), 'utf8');
  const state = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(state);
  const script = `
    local records, sample = {}, nil
    local allowed, hudVisible, now = false, false, 1
    os.time = function() return now end
    local function object(fields)
      fields.IsValid = function() return true end
      return fields
    end
    local hud = object({IsInViewport = function() return hudVisible end,
      GetCachedGeometry = function() return {x=0, y=0, width=1920, height=1080} end})
    local mediaWidth = 1920
    local mediaWidget = object({RenderTransform = {Scale = {X=0.9, Y=0.9}}, GetCachedGeometry = function()
      return {x=(1920-mediaWidth)/2, y=54, width=mediaWidth, height=972}
    end})
    local foreground = object({bEnableSingleLayoutBackdropFill = true,
      BoundWidget = mediaWidget,
      IsCurrentMediaStreamedVideo = function() return true end,
      StreamingLastVideoPath = 'fixture/Extracted/fanservice-neutral/synthetic.mp4'})
    local background = object({IsCurrentMediaStreamedVideo = function() return true end,
      StreamingLastVideoPath = 'fixture/Content/Movies/original.mp4'})
    local manager = object({UIManager = hud, MediaPlaybackManager = foreground, BackgroundVideoManager = background})
    function FindFirstOf() return manager end
    local slate = object({
      GetAbsoluteSize = function(_, g) return {X=g.width, Y=g.height} end,
      GetLocalTopLeft = function() return {X=0, Y=0} end,
      LocalToAbsolute = function(_, g, p) return {X=g.x+p.X, Y=g.y+p.Y} end
    })
    function StaticFindObject(path)
      assert(path == '/Script/UMG.Default__SlateBlueprintLibrary')
      return slate
    end
    function LoopInGameThreadWithDelay(_, callback) sample = callback end
    function dofile() return {evaluate = function() return allowed end} end
    print = function(record) table.insert(records, record) end
    assert(load(${JSON.stringify(probe)}, '@/fixture/Mods/Probe/Scripts/main.lua'))()
    sample()
    assert(#records == 0, 'age gate was bypassed')
    allowed = true
    now = 500
    sample()
    assert(#records == 0, 'menu was sampled as gameplay')
    hudVisible = true
    sample()
    sample()
    assert(#records == 1, 'unchanged state emitted twice')
    assert(records[1]:find('source=fanservice-video', 1, true))
    assert(records[1]:find('source=original-video', 1, true))
    assert(records[1]:find('backdropFill=true', 1, true))
    assert(records[1]:find('HUD bounds=0,0 1920x1080', 1, true))
    assert(records[1]:find('bounds=0,54 1920x972', 1, true))
    assert(records[1]:find('renderScale=0.9x0.9', 1, true))
    assert(not records[1]:find('synthetic.mp4', 1, true), 'local filename was logged')
    mediaWidth = 1728
    sample()
    assert(#records == 2)
    assert(records[2]:find('bounds=96,54 1728x972', 1, true))
    mediaWidget.GetCachedGeometry = function() error('not yet painted') end
    sample()
    assert(#records == 3)
    assert(records[3]:find('bounds=unavailable', 1, true))
    local displayed = object({GetAddress = function() return 10 end,
      Blueprint_GetSizeX = function() return 320 end, Blueprint_GetSizeY = function() return 480 end})
    local pending = object({GetAddress = function() return 11 end,
      Blueprint_GetSizeX = function() return 1280 end, Blueprint_GetSizeY = function() return 720 end})
    foreground.IsCurrentMediaStreamedVideo = function() return false end
    foreground.StaticImageTexture = displayed
    foreground.PendingStaticTexture = pending
    mediaWidget.Brush = {ResourceObject=displayed}
    sample()
    assert(#records == 4)
    assert(records[4]:find('source=other presentedTexture=static#1 320x480', 1, true))
    mediaWidget.Brush.ResourceObject = pending
    sample()
    assert(#records == 5)
    assert(records[5]:find('source=other presentedTexture=pending#2 1280x720', 1, true))
    foreground.StaticImageTexture = pending
    foreground.PendingStaticTexture = nil
    sample()
    assert(#records == 6)
    assert(records[6]:find('source=other presentedTexture=static#2 1280x720', 1, true))
    foreground.BoundWidget = nil
    foreground.BoundBackdropWidget = object({Brush = {ResourceObject = pending}})
    mediaWidget.GetVisibility = function() return 4 end
    foreground.SlotWidgetsArray = {ForEach = function(_, visit)
      visit(1, {get = function() return mediaWidget end})
      visit(2, {get = function() return object({Brush = {ResourceObject = displayed}}) end})
    end}
    sample()
    assert(#records == 7)
    assert(records[7]:find('presentedTexture=unavailable', 1, true))
    assert(records[7]:find('slots=[1 visibility=4 texture=static#1 1280x720 sharesBackdrop=true', 1, true))
    assert(records[7]:find('2 visibility=? texture=other#1 320x480 sharesBackdrop=false', 1, true))
    now = 801
    foreground.bEnableSingleLayoutBackdropFill = false
    sample()
    assert(#records == 7, 'probe ran past its sample window')
    hudVisible = false
    sample()
    assert(#records == 7, 'probe sampled between rounds')
    hudVisible = true
    now = 1000
    sample()
    assert(#records == 8, 'probe did not resume in the next round')
    assert(records[8]:find('backdropFill=false', 1, true))
    assert(records[8]:find('texture=static#1 1280x720 sharesBackdrop=true', 1, true))
  `;
  const status = lauxlib.luaL_dostring(state, to_luastring(script));
  const message = status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(state, -1));
  lua.lua_close(state);
  assert.equal(status, lua.LUA_OK, message);
});
