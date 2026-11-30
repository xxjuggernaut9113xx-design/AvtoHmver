import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lua,lauxlib,lualib,to_luastring,to_jsstring} from 'fengari';

function runLua(suite) {
 const state=lauxlib.luaL_newstate();
 lualib.luaL_openlibs(state);
 const status=lauxlib.luaL_dostring(state,to_luastring(suite));
 const message=status===lua.LUA_OK?'':to_jsstring(lua.lua_tostring(state,-1));
 lua.lua_close(state);
 assert.equal(status,lua.LUA_OK,message);
}

test('v005 video session validates commands and arms only after gameplay heartbeat', () => {
 const module=readFileSync(new URL('../runtime-v005/Scripts/video_session.lua',import.meta.url),'utf8');
 const suite=`
local Video = require('video_session')
local armed, cleared, calls = {}, 0, 0
local v = Video.new({decode=function(s) return s:gsub('%%20',' ') end,
  arm=function(id,map) calls=calls+1; armed[id]=map; return true end,
  clear=function() cleared=cleared+1 end, status=function() return 'ready' end})
local command='FANSERVICE_VIDEO_1\\n11\\n3\\n1-3\\nnative-video-11\\nC:/Game/CockHero/Extracted/fanservice-pack/media/A%20.mp4\\thttp://127.0.0.1:8123/'..string.rep('a',48)..'/1'
assert(v:prepare(command,'11',3,'1-3','profile'))
assert(v:hasPending())
local wait=table.concat({'native-video-11','100','waiting',''}, string.char(10))
assert(not v:serverNotice(wait,100))
assert(v:activate()==nil and calls==0)
assert(v:update('profile',nil)==nil)
assert(v:update('profile','level-1')=='native-video-11' and calls==0)
assert(v:activate()=='native-video-11' and calls==1)
assert(not v:hasPending())
assert(v:serverNotice(wait,102)=='waiting')
local saved=wait:gsub('waiting','saved')
assert(v:serverNotice(saved,101)=='saved')
assert(not v:serverNotice(saved,103))
local restored=wait:gsub('waiting','reconnected')
assert(v:serverNotice(restored,101)=='reconnected')
assert(not v:serverNotice(restored,103) and not v:serverNotice(restored,99))
assert(not v:serverNotice(restored:gsub('video%-11','video-12'),100))
assert(not v:serverNotice(wait:gsub('waiting','clear'),100))
assert(not v:serverNotice(wait..'extra',100))
assert(armed['native-video-11']['C:/Game/CockHero/Extracted/fanservice-pack/media/A .mp4'])
assert(v:update('profile','level-1')=='native-video-11')
assert(v:update('profile','level-2')==nil and cleared==1)
assert(not v:serverNotice(restored,100))
assert(v:activate()==nil)
local bad=command..'\\nC:/GAME/COCKHERO/EXTRACTED/FANSERVICE-PACK/MEDIA/a%20.mp4\\thttp://127.0.0.1:8123/'..string.rep('b',48)..'/2'
local ok=pcall(function() Video.parse(bad,function(s) return s:gsub('%%20',' ') end) end); assert(not ok)
local fresh=command:gsub('\\n11\\n3\\n1%-3\\n','\\n12\\n4\\n1-4\\n'):gsub('native%-video%-11','native-video-12')
ok=pcall(function() v:prepare(fresh,'11',3,'1-3','profile') end); assert(not ok)
ok=pcall(function() v:prepare(command,'11',3,'1-3','profile') end); assert(not ok)
assert(v:prepare(fresh,'12',4,'1-4','profile')=='native-video-12')
assert(v:update('other','level-3')==nil and v:activate()==nil)
assert(calls==1)
`;
 runLua('package.preload["video_session"]=function()\n'+module+'\nend\n'+suite);
});

test('the single-video layout insets imported foreground and restores the native layout on exit', () => {
 const source=readFileSync(new URL('../runtime-v005/Scripts/main.lua',import.meta.url),'utf8');
 const layout=source.slice(source.indexOf('local scaleToFit, importedVideoScale'),source.indexOf('local videoNoticeText'));
 runLua(`
local function valid(value) return value and value:IsValid() end
local function text(value) return value end
local widget = {
 IsValid=function() return true end, GetAddress=function() return 10 end,
 RenderTransform={Scale={X=1,Y=1}}, RenderTransformPivot={X=0,Y=0},
 GetVisibility=function(self) return self.visibility end, visibility=0,
 SetRenderScale=function(self,scale) self.RenderTransform.Scale=scale end,
 SetRenderTransformPivot=function(self,pivot) self.RenderTransformPivot=pivot end,
}
local controller = {
 IsValid=function() return true end, GetAddress=function() return 11 end,
 IsCurrentMediaStreamedVideo=function(self) return self.streaming end,
 streaming=true, BoundScaleBox=widget, CropModePreference=0,
 bEnableSingleLayoutBackdropFill=true,
 SetCropMode=function(self,mode) self.CropModePreference=mode end,
 SetSingleLayoutBackdropEnabled=function(self,enabled) self.bEnableSingleLayoutBackdropFill=enabled end,
}
local hud = {IsValid=function() return true end, IsInViewport=function() return true end}
local nativeBackground = {bEnableSingleLayoutBackdropFill=true}
local function FindFirstOf() return {
 IsValid=function() return true end, UIManager=hud, MediaPlaybackManager=controller, BackgroundVideoManager=nativeBackground
} end
${layout}
local imported = 'E:/Fixture/CockHero/Extracted/fanservice-neutral/media/neutral.mp4'
controller.StreamingLastVideoPath=imported
updateImportedVideoLayout(false)
assert(widget.RenderTransform.Scale.X==1 and controller.bEnableSingleLayoutBackdropFill)
updateImportedVideoLayout(true)
updateImportedVideoLayout(false)
assert(widget.RenderTransform.Scale.X==0.9 and widget.RenderTransform.Scale.Y==0.9)
assert(widget.RenderTransformPivot.X==0.5 and widget.RenderTransformPivot.Y==0.5)
assert(controller.CropModePreference==2 and not controller.bEnableSingleLayoutBackdropFill)
assert(nativeBackground.bEnableSingleLayoutBackdropFill)
controller.StreamingLastVideoPath='E:/Fixture/CockHero/Content/Movies/original.mp4'
updateImportedVideoLayout(false)
assert(widget.RenderTransform.Scale.X==1 and widget.RenderTransformPivot.X==0)
assert(controller.CropModePreference==0 and controller.bEnableSingleLayoutBackdropFill)
controller.StreamingLastVideoPath=imported
controller.CropModePreference=1
updateImportedVideoLayout(false)
widget.visibility=1
updateImportedVideoLayout(false)
assert(controller.CropModePreference==1 and widget.RenderTransform.Scale.X==1)
widget.visibility=0
updateImportedVideoLayout(false)
updateImportedVideoLayout(true)
assert(controller.CropModePreference==1 and controller.bEnableSingleLayoutBackdropFill)
`);
});

test('the progression hook and original gameplay HUD publish the same-profile session before arming', () => {
 const source=readFileSync(new URL('../runtime-v005/Scripts/main.lua',import.meta.url),'utf8');
 const wiring=source.slice(source.indexOf('local function setupVideo()'),source.indexOf('local videoSetup'));
 const gameplay=source.slice(source.indexOf('local function startVideo('),source.indexOf('LoopInGameThreadWithDelay(500'));
 runLua(`
local hooks, events = {}, {}
local video, videoKey, videoSequence, videoHud = nil, nil, 0, nil
local directory, signature, profileChanged, generation, epoch = '.', 'profile', false, 3, '10-3'
local function log() end
local manager = {GetAddress=function() return 100 end}
local foreign = {GetAddress=function() return 200 end}
local pending, inViewport = true, false
local hud = {GetAddress=function() return 300 end, IsInViewport=function() return inViewport end}
local function valid(value) return value ~= nil end
local function FindFirstOf(class)
 if class == 'BP_GlobalManager_C' then return {UIManager=hud} end
 return {ProgressionManager=manager}
end
local function context() return 'store','current-profile','profile' end
local function catalog() return 'catalog' end
local broker = {update=function(_,_,_,_,_,id) events[#events+1]=id or 'heartbeat cleared' end}
local function RegisterHook(path, callback) hooks[path]=callback end
local Companion = {decode=function(v) return v end}
local function stopVideo()
 videoKey, videoHud=nil,nil
 if video then video:clear() end
end
package.loadlib=function()
 return function()
  FanserviceVideoArm=function() end
  FanserviceVideoClear=function() end
  FanserviceVideoStatus=function() end
 end
end
dofile=function()
 return {new=function()
  return {
   hasPending=function() return pending end,
   update=function(_,identity,key) assert(identity=='profile' and key==tostring(videoSequence));return 'native-video-123' end,
   activate=function() events[#events+1]='armed';pending=false;return 'native-video-123' end,
   clear=function() events[#events+1]='clear decoder';pending=false end,
  }
 end}
end
${gameplay}
${wiring}
setupVideo()
local start=assert(hooks['/Script/CockHero.ProgressionManager:StartNewSession'])
local finish=assert(hooks['/Script/CockHero.ProgressionManager:EndSession'])
start({get=function() return foreign end})
assert(#events==0)
start({get=function() return manager end})
assert(events[1]=='native-video-123' and events[2]=='armed' and videoKey=='1')
finish({get=function() return foreign end})
assert(#events==2 and videoKey=='1')
finish({get=function() return manager end})
assert(events[3]=='clear decoder' and events[4]=='heartbeat cleared' and videoKey==nil)
pending=true
pollVideoHud(false, context())
assert(#events==4 and videoKey==nil)
inViewport=true
pollVideoHud(true, context())
assert(#events==4 and videoKey==nil)
pollVideoHud(false, context())
assert(events[5]=='native-video-123' and events[6]=='armed' and videoKey=='2' and videoHud==300)
start({get=function() return manager end})
assert(#events==6 and videoKey=='2')
inViewport=false
pollVideoHud(false, context())
assert(events[7]=='clear decoder' and videoKey==nil and videoHud==nil)
`);
});
