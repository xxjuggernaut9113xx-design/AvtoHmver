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
    local hud = object({IsInViewport = function() return hudVisible end})
    local foreground = object({bEnableSingleLayoutBackdropFill = true,
      IsCurrentMediaStreamedVideo = function() return true end,
      StreamingLastVideoPath = 'fixture/Extracted/fanservice-neutral/synthetic.mp4'})
    local background = object({IsCurrentMediaStreamedVideo = function() return true end,
      StreamingLastVideoPath = 'fixture/Content/Movies/original.mp4'})
    local manager = object({UIManager = hud, MediaPlaybackManager = foreground, BackgroundVideoManager = background})
    function FindFirstOf() return manager end
    function LoopInGameThreadWithDelay(_, callback) sample = callback end
    function dofile() return {evaluate = function() return allowed end} end
    print = function(record) table.insert(records, record) end
    assert(load(${JSON.stringify(probe)}, '@/fixture/Mods/Probe/Scripts/main.lua'))()
    sample()
    assert(#records == 0, 'age gate was bypassed')
    allowed = true
    sample()
    assert(#records == 0, 'menu was sampled as gameplay')
    hudVisible = true
    sample()
    sample()
    assert(#records == 1, 'unchanged state emitted twice')
    assert(records[1]:find('source=fanservice-video', 1, true))
    assert(records[1]:find('source=original-video', 1, true))
    assert(records[1]:find('backdropFill=true', 1, true))
    assert(not records[1]:find('synthetic.mp4', 1, true), 'local filename was logged')
    now = 302
    foreground.bEnableSingleLayoutBackdropFill = false
    sample()
    assert(#records == 1, 'probe ran past its sample window')
  `;
  const status = lauxlib.luaL_dostring(state, to_luastring(script));
  const message = status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(state, -1));
  lua.lua_close(state);
  assert.equal(status, lua.LUA_OK, message);
});
