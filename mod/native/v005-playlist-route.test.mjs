import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lua,lauxlib,lualib,to_luastring,to_jsstring} from 'fengari';

test('encoded Playlist request reaches each visible native menu handler once', () => {
 const source = readFileSync(new URL('../runtime-v005/Scripts/main.lua', import.meta.url), 'utf8');
 const companion = readFileSync(new URL('../runtime/Scripts/companion.lua', import.meta.url), 'utf8');
 const navigation = source.slice(source.indexOf('local playlistRequest'), source.indexOf('local function entryDocumentURL'));
 const dispatch = source.slice(source.indexOf('local function pollPanel'), source.indexOf('LoopInGameThreadWithDelay(500'));
 const suite = `
local Companion = (function()
${companion}
end)()
local time, startCount, manageCount = 0, 0, 0
os.time = function() return time end
local function valid(widget) return widget ~= nil end
local function quote(value) return '"' .. value .. '"' end
local function text(value) return value end
local function log() end
local function visible() return true end
local owner = {StartGameButton = {IsVisible = visible}}
local Guard = {evaluate = visible}
local page, epoch, lastRequest, javascript = 'http://fixture/fanservice/', '1-2', 0, ''
local title, reply, screen, savedPanelURL, redirected, closed
local browser = {
 GetUrl = function() return redirected or savedPanelURL or page end,
 GetTitle = function() return title end,
 ExecuteJavascript = function(_, value)
  if value:find('.receive(', 1, true) then reply = value end
 end,
}
local broker = {request = function() error('Playlist escaped the local route') end}
local function closePanel() closed=true end
local function FindFirstOf(class)
 if class == 'SongManager_WIDGET_C' then return screen and screen.MusicPlaylistManager end
 assert(class == 'GameModeCustomizationScreen_WIDGET_C')
 return screen
end
${navigation}
${dispatch}
owner[startPlaylistNavigation] = function(self)
 assert(self == owner)
 startCount = startCount + 1
end
title = 'FANSERVICE_RPC:1-2:1:openplaylist:%7B%7D'
pollPanel(); pollPanel(); pollOriginalPlaylist()
assert(startCount == 1 and manageCount == 0 and reply == nil)
local managerVisible, selected, manageReady = false, false, false
screen = {
 IsVisible = visible, IsInViewport = visible, PlaylistModeButton = {IsVisible = visible},
 ManagePlaylistButton = {IsVisible = function() return selected and manageReady end},
}
screen[selectPlaylistMode] = function(self)
 assert(self == screen and not selected)
 selected = true
end
screen[managePlaylist] = function(self)
 assert(self == screen)
 manageCount = manageCount + 1
 managerVisible = true
 self.MusicPlaylistManager = {IsVisible = function() return managerVisible end, IsInViewport = visible}
end
pollOriginalPlaylist()
assert(selected and manageCount == 0)
manageReady = true
pollOriginalPlaylist(); pollOriginalPlaylist()
assert(manageCount == 1 and reply:find('"opened":true', 1, true))

title = 'FANSERVICE_RPC:1-2:2:openplaylist:%7B%22data%22%3A1%7D'
pollPanel()
assert(startCount == 1 and reply:find('Invalid original Playlist request', 1, true))

title = 'FANSERVICE_RPC:1-2:3:openplaylist:%7B%7D'
screen = nil
pollPanel()
time = 5
pollOriginalPlaylist()
assert(startCount == 2 and manageCount == 1 and reply:find('did not become available', 1, true))

savedPanelURL='data:text/html,exact-saved-panel'
local requests={}
local pendingReply
broker.request=function(_,action,_,respond,decoder)
 requests[#requests+1]=action
 if action=='companionread' then pendingReply=respond
 elseif action=='videoprepare' then assert(decoder==true);respond('{"ok":true}') end
end
title='FANSERVICE_RPC:1-2:4:openplaylist:%7B%7D';pollPanel()
assert(reply:find('unavailable in Saved videos',1,true) and #requests==0)
title='FANSERVICE_RPC:1-2:5:companionread:%7B%7D';pollPanel();pollPanel()
assert(#requests==1 and requests[1]=='companionread')
reply=nil
redirected='data:text/html,changed-document';pendingReply('{"ok":true}')
assert(reply==nil)
pollPanel();assert(closed)
redirected=nil
video={}
title='FANSERVICE_RPC:1-2:6:videoprepare:%7B%7D';pollPanel()
assert(#requests==2 and requests[2]=='videoprepare' and reply:find('"ok":true',1,true))
`;
 const state = lauxlib.luaL_newstate();
 lualib.luaL_openlibs(state);
 const status = lauxlib.luaL_dostring(state, to_luastring(suite));
 const message = status === lua.LUA_OK ? '' : to_jsstring(lua.lua_tostring(state, -1));
 lua.lua_close(state);
 assert.equal(status, lua.LUA_OK, message);
});
