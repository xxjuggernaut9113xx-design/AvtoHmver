import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {NativeCompanionHost} from './host.mjs';
import {nativeBuildConfig,DEFAULT_NATIVE_BUILD} from './game-identity.mjs';
import {sealConnection} from './sealed-test.mjs';
import {createHash} from 'node:crypto';
import {syncBuiltinESMExports} from 'node:module';
import {VIDEO_LIBRARY_HEADER} from './video-relay.mjs';
const pack={id:'custom:test',name:'Synthetic',description:'Neutral fixture',library_id:'library-one',unlock_cost:1,selection:{ids:[1],rules:[]}};
const music={protocol:1,library_id:'library-one',track_id:1,recording_id:'sha1:'+'a'.repeat(40),duration:12,native_stream_url:'/api/music/tracks/1/stream?native=true',beatmap:{meta:{duration:12,bpm:120},beats:[{time:0,type:'stroke'},{time:1,type:'rest'}],events:[]}};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
async function fixture(t,fetch=async()=>json({}),{buildId=DEFAULT_NATIVE_BUILD}={}){
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'native-host-'));t.after(()=>fs.rm(base,{recursive:true,force:true}));
 const runtimeDir=path.join(base,'runtime'),gameRoot=path.join(base,'game'),packs=path.join(gameRoot,nativeBuildConfig(buildId).packDirectory);await fs.mkdir(runtimeDir);await fs.mkdir(packs,{recursive:true});
 await fs.writeFile(path.join(runtimeDir,'server-origin.txt'),'http://127.0.0.1:42169\n');
 const state={protocol:1,build_id:buildId,slot:'PlayerSave',user_index:0,save_address:'101',store_address:'202',generation:1,epoch:'123-1',updated_at:1000,native_catalog:{unlock_points:4,packs:[{id:'fanservice-test-123',owned:true,enabled:true}]}};
 const pulse=()=>fs.writeFile(path.join(runtimeDir,'.fanservice-companion.state'),JSON.stringify(state));await pulse();
 await fs.writeFile(path.join(packs,'.fanservice-receipts.json'),JSON.stringify({version:1,packs:{[pack.id]:{custom_id:pack.id,build_id:state.build_id,filename:'fanservice-test-123.chpack',sha256:'b'.repeat(64)}}}));
 const host=await new NativeCompanionHost({verifyBuild:false,runtimeDir,gameRoot,storeRoot:path.join(base,'data'),buildId,fetch:(url,options)=>String(url).endsWith('/capabilities')?json({library_id:'library-one'}):fetch(url,options),now:()=>1000,timeoutMs:50}).initialize();let sequence=0;
 const request=(action,payload={})=>({action,payload,nonce:'123-1-'+(++sequence),generation:state.generation,epoch:state.epoch});
 const call=async(action,payload)=>{if(action==='syncconfigure'&&payload?.key){const exchange=await host.handle(request('synchandshake'));payload=await sealConnection(exchange,payload);}return host.handle(request(action,payload));};
 return {base,runtimeDir,gameRoot,state,pulse,host,request,call};
}
function deliveryFixture(){
 const audio=Buffer.alloc(16044);audio.write('RIFF');audio.writeUInt32LE(audio.length-8,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(1,22);audio.writeUInt32LE(8000,24);audio.writeUInt32LE(16000,28);audio.writeUInt16LE(2,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(16000,40);
 const manifest={protocol:1,library_id:'library-one',track_id:1,recording_id:'sha1:'+createHash('sha1').update(audio).digest('hex'),duration:1,beatmap:{meta:{title:'Delivered neutral',duration:1,bpm:120,offset:0},beats:[{time:.5,type:'stroke'}],events:[]}};
 return {audio,manifest};
}
test('v005 music delivery uses only its original library and confirmed profile revision',async t=>{
 const {audio,manifest}=deliveryFixture();
 const f=await fixture(t,async url=>url.endsWith('/stream')?new Response(audio):json(manifest),{buildId:'v0051-hotfix-public-a8f46896'});
 const library=path.join(f.gameRoot,'CockHero/beatmaps');await fs.mkdir(library);
 const result=await f.call('musicdeliver',{track_id:1,expected_revision:0});
 assert.equal(result.title,'Delivered neutral');assert.equal(path.dirname(result.directory),library);
 assert.deepEqual(await fs.readFile(path.join(result.directory,'song.wav')),audio);
 assert.equal(f.state.native_catalog.unlock_points,4);
 await assert.rejects(f.call('musicdeliver',{track_id:1,expected_revision:3}),/definitions changed/);
 await assert.rejects(f.call('musicdeliver',{track_id:1,expected_revision:0,output_directory:'elsewhere'}),/positive Server/);
 const old=await fixture(t);await assert.rejects(old.call('musicdeliver',{track_id:1,expected_revision:0}),/pinned v0.05/);
});
test('v005 profile change during music download prevents original-library publication',async t=>{
 const {audio,manifest}=deliveryFixture();let f;
 f=await fixture(t,async url=>{if(url.endsWith('/stream')){f.state.slot='AnotherProfile';await f.pulse();return new Response(audio);}return json(manifest);},{buildId:'v0051-hotfix-public-a8f46896'});
 const library=path.join(f.gameRoot,'CockHero/beatmaps');await fs.mkdir(library);
 await assert.rejects(f.call('musicdeliver',{track_id:1,expected_revision:0}),/profile|context|generation/i);
 assert.deepEqual(await fs.readdir(library),[]);
});
test('native file IPC binds profile and nonce and retains its request for the native sender',async t=>{
 const f=await fixture(t),request=f.request('companionread');const packet=`FANSERVICE_COMPANION_1\n${request.nonce}\n1\n123-1\ncompanionread\n{}`;
 await fs.writeFile(path.join(f.runtimeDir,'.fanservice-companion.request'),packet);assert.equal(await f.host.pollOnce(),true);
 const response=await fs.readFile(path.join(f.runtimeDir,'.fanservice-companion.response.'+request.nonce),'utf8');assert.ok(response.startsWith(`FANSERVICE_COMPANION_1\n${request.nonce}\n1\n`));assert.equal(JSON.parse(response.split('\n').slice(3).join('\n')).data.binding.slot,'PlayerSave');assert.equal(await f.host.pollOnce(),false);assert.equal(await fs.readFile(path.join(f.runtimeDir,'.fanservice-companion.request'),'utf8'),packet);
});
test('explicit v005 host uses its native receipt root and rejects mixed-build state',async t=>{
 const buildId='v0051-hotfix-public-a8f46896',f=await fixture(t,undefined,{buildId});
 const legacy=path.join(f.gameRoot,'CockHero/Binaries/Win64/packs');await fs.mkdir(legacy,{recursive:true});await fs.writeFile(path.join(legacy,'.fanservice-receipts.json'),'foreign-v004-path');
 const state=await f.call('companionread');assert.equal(state.binding.build_id,buildId);
 assert.equal(f.host.buildId,buildId);assert.throws(()=>{f.host.buildId=DEFAULT_NATIVE_BUILD;},TypeError);
 await f.host.authorize(await f.host.context(),pack.id,{enabled:true});
 const file=path.join(f.gameRoot,'CockHero/packs/.fanservice-receipts.json'),ledger=JSON.parse(await fs.readFile(file,'utf8'));
 ledger.packs[pack.id].build_id=DEFAULT_NATIVE_BUILD;await fs.writeFile(file,JSON.stringify(ledger));
 await assert.rejects(f.host.authorize(await f.host.context(),pack.id),/receipt ledger is unsafe/);
 f.state.build_id=DEFAULT_NATIVE_BUILD;await f.pulse();await assert.rejects(f.call('companionread'),/heartbeat/);
});
test('persisted sessions require the expected build; untagged legacy sessions remain v004-only',async t=>{
 for(const buildId of [DEFAULT_NATIVE_BUILD,'v0051-hotfix-public-a8f46896']){
  const f=await fixture(t,undefined,{buildId}),file=path.join(f.runtimeDir,'.fanservice-music-sessions.json');
  const entry={slot:'PlayerSave',user_index:0,session_id:'native-123-1-1'};
  const reopen=()=>new NativeCompanionHost({verifyBuild:false,buildId,runtimeDir:f.runtimeDir,gameRoot:f.gameRoot,storeRoot:path.join(f.base,'data'),now:()=>1000}).initialize();
  await fs.writeFile(file,JSON.stringify({'123-1-1':entry}));
  if(buildId===DEFAULT_NATIVE_BUILD)assert.equal((await reopen()).sessions.size,1);else await assert.rejects(reopen(),/session registry/);
  await fs.writeFile(file,JSON.stringify({'123-1-1':{...entry,build_id:buildId===DEFAULT_NATIVE_BUILD?'v0051-hotfix-public-a8f46896':DEFAULT_NATIVE_BUILD}}));
  await assert.rejects(reopen(),/session registry/);
 }
});
test('v005 soundtrack pins survive restart and release from their own build namespace',async t=>{
 const buildId='v0051-hotfix-public-a8f46896';
 const f=await fixture(t,async url=>{
  if(String(url).includes('/resolve'))return json({library_id:'library-one',media:[{id:1,type:'image',file:'sample.png',tags:['slow'],url:'/api/media/1/stream'}]});
  if(String(url).includes('/manifest'))return json(music);
  const headers=String(url).includes('/api/media/')?{[VIDEO_LIBRARY_HEADER]:pack.library_id}:{};
  return new Response('neutral',{headers});
 },{buildId});
 await f.call('definitions',{expected_revision:0,packs:[pack]});await f.call('snapshotdownload',{pack_id:pack.id,track_id:1,expected_revision:1});const prepared=await f.call('musicprepare',{pack_id:pack.id});
 const saved=JSON.parse(await fs.readFile(path.join(f.runtimeDir,'.fanservice-music-sessions.json'),'utf8'));assert.equal(saved[prepared.command_nonce].build_id,buildId);
 const packet=await fs.readFile(path.join(f.runtimeDir,'.fanservice-music-command.'+prepared.command_nonce),'utf8'),file=new URL(decodeURIComponent(packet.split('\n')[4]));await f.call('snapshotdelete',{pack_id:pack.id});assert.ok((await fs.stat(file)).size>0);
 const restarted=await new NativeCompanionHost({verifyBuild:false,buildId,runtimeDir:f.runtimeDir,gameRoot:f.gameRoot,storeRoot:path.join(f.base,'data'),now:()=>1000}).initialize();
 f.state.stopped_music=[prepared.command_nonce];await f.pulse();await restarted.reapStopped();assert.equal(restarted.sessions.size,0);await assert.rejects(fs.stat(file),{code:'ENOENT'});
});
test('definition writes strip all native authority and reject stale native generations',async t=>{
 const f=await fixture(t);await f.call('definitions',{expected_revision:0,packs:[{...pack,owned:true,enabled:true,unlock_points:999,progression:{level:30}}]});const result=await f.call('companionread');assert.deepEqual(result.packs,[pack]);assert.equal(result.unlock_points,undefined);
 const old=f.request('definitions',{expected_revision:1,packs:[]});f.state.generation++;await f.pulse();await assert.rejects(f.host.handle(old),/stale generation/);assert.equal((await f.call('companionread')).revision,1);
 f.state.updated_at=900;await f.pulse();await assert.rejects(f.call('companionread'),/stale or invalid/);
});
test('sync upload has neutral wire wallet and never exports native ownership',async t=>{
 let body;const f=await fixture(t,async(url,options)=>{body=JSON.parse(options.body);return json({revision:1});});await f.call('definitions',{expected_revision:0,packs:[pack]});await f.call('syncconfigure',{id:'native-fixture',key:'a'.repeat(64),revision:0});await f.call('syncupload',{expected_revision:1});assert.deepEqual(body.profile,{version:1,kind:'fanservice-native-companion',unlock_points:0,packs:[pack]});assert.equal((await f.call('companionread')).sync.revision,1);
});
test('remote sync requires preview and optimistic apply, ignores remote wallet and preserves conflicts',async t=>{
 const f=await fixture(t,async()=>json({revision:7,profile:{version:1,unlock_points:999,progression:{level:999},packs:[{...pack,owned:true,enabled:true}]}}));await f.call('syncconfigure',{id:'fixture',key:'a'.repeat(64),revision:0});const preview=await f.call('syncpreview');assert.equal((await f.call('companionread')).packs.length,0);assert.deepEqual(preview.packs,[pack]);assert.deepEqual(preview.local_packs,[]);
 await f.call('definitions',{expected_revision:0,packs:[]});await assert.rejects(f.call('syncapply',{preview_token:preview.preview_token,expected_revision:0}),/stale/);assert.equal((await f.call('companionread')).packs.length,0);
 const latest=await f.call('syncpreview');await f.call('syncapply',{preview_token:latest.preview_token,expected_revision:1,choices:{'custom:test':'remote'}});const saved=await f.call('companionread');assert.deepEqual(saved.packs,[pack]);assert.equal(saved.progression,undefined);assert.equal(saved.sync.revision,7);
});
test('per-pack sync apply honors choices, checks the reviewed remote revision, and leaves definitions on stale review',async t=>{
 let remoteRevision=7;const remote={...pack,name:'Remote name'},remoteOnly={...pack,id:'custom:remote',name:'Remote only'};
 const f=await fixture(t,async()=>json({revision:remoteRevision,profile:{version:1,unlock_points:999,packs:[remote,remoteOnly]}}));
 await f.call('definitions',{expected_revision:0,packs:[{...pack,name:'Local name'},{...pack,id:'custom:local',name:'Local only'}]});
 const context=await f.host.context(),store=await f.host.store(context);const localSnapshot=await store.downloadSnapshot('custom:local',{manifest:{library_id:'library-one',media:[{id:1,type:'image',file:'saved.png',tags:['slow'],url:'/api/media/1'}]},origin:'http://127.0.0.1:42169',fetch:async()=>new Response('device snapshot',{headers:{'content-length':'15'}}),expectedRevision:1});
 await f.call('syncconfigure',{id:'fixture',key:'a'.repeat(64),revision:0});const preview=await f.call('syncpreview');
 assert.equal(preview.local_packs.length,2);assert.equal(preview.packs.length,2);
 remoteRevision=8;await assert.rejects(f.call('syncapply',{preview_token:preview.preview_token,expected_revision:2,choices:{'custom:test':'local','custom:local':'remove','custom:remote':'remote'}}),/Remote profile changed after review/);
 assert.deepEqual((await f.call('companionread')).packs.map(item=>item.name),['Local name','Local only']);
 const latest=await f.call('syncpreview');await f.call('syncapply',{preview_token:latest.preview_token,expected_revision:2,choices:{'custom:test':'local','custom:local':'remove','custom:remote':'remote'}});
 const applied=await f.call('companionread');assert.deepEqual(applied.packs.map(item=>[item.id,item.name]),[['custom:test','Local name'],['custom:remote','Remote only']]);assert.equal(applied.sync.revision,8);assert.equal(applied.snapshots['custom:local'].generation,localSnapshot.generation);assert.equal(await fs.readFile(localSnapshot.media[0].path,'utf8'),'device snapshot');
 await f.call('definitions',{expected_revision:applied.revision,packs:applied.packs});const afterDraftSave=await f.call('companionread');assert.equal(afterDraftSave.snapshots['custom:local'].generation,localSnapshot.generation);assert.equal(await fs.readFile(localSnapshot.media[0].path,'utf8'),'device snapshot');
});
test('profile changes while HTTP is pending discard remote sync data',async t=>{
 let release;const f=await fixture(t,()=>new Promise(resolve=>release=resolve));await f.call('syncconfigure',{id:'fixture',key:'a'.repeat(64),revision:0});const pending=f.call('syncpreview');while(!release)await new Promise(resolve=>setTimeout(resolve,1));f.state.slot='AnotherSave';await f.pulse();release(json({revision:1,profile:{version:1,packs:[pack]}}));await assert.rejects(pending,/stale work/);assert.deepEqual((await f.call('companionread')).packs,[]);
});
test('music command accepts only fixed Server manifests and authoritative owned enabled packs',async t=>{
 const f=await fixture(t,async()=>json(music));f.state.native_catalog.packs[0].enabled=false;await f.pulse();await assert.rejects(f.call('musicprepare',{track_id:1}),/Enable an owned/);
 f.state.native_catalog.packs[0].enabled=true;await f.pulse();const result=await f.call('musicprepare',{track_id:1});const command=await fs.readFile(path.join(f.runtimeDir,'.fanservice-music-command.'+result.command_nonce),'utf8');assert.equal(decodeURIComponent(command.split('\n')[4]),'http://127.0.0.1:42169/api/music/tracks/1/stream?native=true');assert.equal(JSON.parse(command.split('\n').slice(6).join('\n')).meta.bpm,120);
 await assert.rejects(f.call('musicprepare',{url:'https://foreign.invalid/track'}),/positive soundtrack/);
});
const installedVideos = [
 {id: 112, file: 'media/0_slow.mp4', type: 'video'},
 {id: 111, file: 'media/1_medium.mp4', type: 'video'},
];
const resolvedVideos = installedVideos.slice().reverse().map(({id, type}) => ({
 id, type, url: `/api/media/${id}/stream`,
}));

async function videoFixture(t, fetch, videos = installedVideos) {
 const buildId = 'v0051-hotfix-public-a8f46896';
 const f = await fixture(t, fetch, {buildId});
 const ledgerPath = path.join(f.gameRoot, 'CockHero/packs/.fanservice-receipts.json');
 const ledger = JSON.parse(await fs.readFile(ledgerPath, 'utf8'));
 const receipt = ledger.packs[pack.id];
 receipt.live_source = {origin: 'http://127.0.0.1:42169', library_id: pack.library_id, media: videos};
 receipt.payload_hashes = Object.fromEntries(videos.map(item => [item.file, 'a'.repeat(64)]));
 await fs.writeFile(ledgerPath, JSON.stringify(ledger));
 await f.call('definitions', {expected_revision: 0, packs: [pack]});
 return f;
}

test('native video preparation preserves the owned installed filenames and frozen membership', async t => {
 const f = await videoFixture(t, async url => {
  assert.deepEqual(JSON.parse(new URL(url).searchParams.get('selection')), {ids: [112, 111]});
  return json({library_id: pack.library_id, media: resolvedVideos});
 });
 const selection = {pack_id: pack.id, expected_revision: 1};
 const result = await f.call('videoprepare', selection);
 assert.deepEqual(result.media, installedVideos.map(({id, file}) => ({id, file, url: `/api/media/${id}/stream`})));
 assert.equal(result.archive, 'fanservice-test-123.chpack');
 assert.equal(result.library_id, pack.library_id);
 assert.equal(result.origin, 'http://127.0.0.1:42169');
 assert.equal(result.generation, 1);
 assert.equal(result.epoch, '123-1');
 assert.equal(typeof result.profile_id, 'string');
 assert.equal(Object.isFrozen(result.media), true);
 await assert.rejects(f.call('videoprepare', {...selection, expected_revision: 0}), /profile changed/);
 f.state.native_catalog.packs[0].enabled = false;
 await f.pulse();
 await assert.rejects(f.call('videoprepare', selection), /Enable this owned pack/);
});

test('native video preparation validates large packs using the Server explicit-ID limit', async t => {
 const videos = Array.from({length: 501}, (_, index) => ({id: 900 - index, file: `media/${index}.mp4`, type: 'video'}));
 const batchSizes = [];
 const f = await videoFixture(t, async url => {
  const {ids} = JSON.parse(new URL(url).searchParams.get('selection'));
  batchSizes.push(ids.length);
  const media = ids.reverse().map(id => ({id, type: 'video', url: `/api/media/${id}/stream`}));
  return json({library_id: pack.library_id, media});
 }, videos);
 const result = await f.call('videoprepare', {pack_id: pack.id, expected_revision: 1});
 assert.deepEqual(batchSizes, [500, 1]);
 assert.deepEqual(result.media.map(item => item.id), videos.map(item => item.id));
});

test('native video preparation rejects different libraries, stale profile and invalid routes', {timeout: 3000}, async t => {
 const selection = {pack_id: pack.id, expected_revision: 1};
 const entering = Promise.withResolvers();
 const response = Promise.withResolvers();
 const f = await videoFixture(t, () => { entering.resolve(); return response.promise; });
 const pending = f.call('videoprepare', selection);
 const rejected = assert.rejects(pending, /profile|stale|generation/i);
 await entering.promise;
 f.state.slot = 'AnotherProfile';
 await f.pulse();
 response.resolve(json({library_id: pack.library_id, media: resolvedVideos}));
 await rejected;

 const different = await videoFixture(t, async () => json({library_id: 'other-library', media: resolvedVideos}));
 await assert.rejects(different.call('videoprepare', selection), /different library/i);
 const badRoutes = resolvedVideos.map(item => ({...item, url: `${item.url}?spoof=1`}));
 const invalid = await videoFixture(t, async () => json({library_id: pack.library_id, media: badRoutes}));
 await assert.rejects(invalid.call('videoprepare', selection), /invalid native video stream/i);
});

async function issueVideoCommand(f, expectedRevision = 1) {
 const request = f.request('videoprepare', {pack_id: pack.id, expected_revision: expectedRevision, decoder_handoff: true});
 const plan = await f.host.handle(request);
 const file = path.join(f.runtimeDir, '.fanservice-video-command.' + request.nonce);
 const [message, nonce, generation, epoch, session, ...lines] = (await fs.readFile(file, 'utf8')).split('\n');
 assert.deepEqual([message, nonce, generation, epoch, session],
  ['FANSERVICE_VIDEO_1', request.nonce, String(request.generation), request.epoch, plan.session_id]);
 assert.deepEqual(lines.map(line => decodeURIComponent(line.split('\t')[0])), installedVideos.map(item =>
  path.join(f.gameRoot, 'CockHero', 'Extracted', 'fanservice-test-123', item.file)));
 const urls = lines.map(line => line.split('\t')[1]);
 for (const [index, url] of urls.entries()) {
  assert.equal(new URL(url).hostname, '127.0.0.1');
  assert.equal(new URL(url).pathname.split('/').at(-1), String(installedVideos[index].id));
  assert.ok(!JSON.stringify(plan).includes(url), 'Do not send the relay capability to the browser.');
 }
 return {plan, urls};
}

async function saveVideoSnapshot(f, videos = installedVideos) {
 const store = await f.host.store(await f.host.context());
 const manifest = {library_id: pack.library_id, media: videos.map(item => ({
  ...item, tags: ['slow'], url: `/api/media/${item.id}/stream`,
 }))};
 await store.downloadSnapshot(pack.id, {manifest, origin: 'http://127.0.0.1:42169',
  fetch: async () => new Response('cached'), expectedRevision: 1});
 return store;
}

test('a new decoder session uses its complete saved pack during a transport outage', {timeout: 5000}, async t => {
 for (const failsAt of ['resolve', 'probe']) {
  await t.test(failsAt, async t => {
   let offline = true;
   const f = await videoFixture(t, async (url, {method}) => {
    if (String(url).includes('/resolve') && (!offline || failsAt === 'probe')) {
     return json({library_id: pack.library_id, media: resolvedVideos});
    }
    if (offline) throw Object.assign(new Error('Server exited'), {code: 'ECONNREFUSED'});
    return new Response('live', {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
   });
   try {
    await saveVideoSnapshot(f);
    const {plan, urls} = await issueVideoCommand(f, 2);
    f.state.video_session = plan.session_id;
    await f.pulse();
    const cached = await fetch(urls[0] + '/open/1', {headers: {Range: 'bytes=1-3'}});
    assert.equal(cached.status, 206);
    assert.equal(await cached.text(), 'ach');
    offline = false;
    assert.equal(await (await fetch(urls[0] + '/open/2')).text(), 'live');
    assert.equal(await (await fetch(urls[0] + '/open/1')).text(), 'cached');
   } finally { await f.host.closeVideoRelay(); }
  });
 }
});

test('offline decoder preparation rejects incomplete copies and authorization failures', {timeout: 5000}, async t => {
 let failure = 'offline';
 const f = await videoFixture(t, async (url, {method}) => {
  if (failure === 'offline') throw Object.assign(new Error('Server exited'), {code: 'ECONNREFUSED'});
  if (failure === 'denied') return json({error: 'Permission denied'}, 403);
  if (method === 'HEAD') return new Response(null, {status: 412, headers: {[VIDEO_LIBRARY_HEADER]: 'other'}});
  return json({library_id: pack.library_id, media: resolvedVideos});
 });
 t.after(() => f.host.closeVideoRelay());
 const store = await saveVideoSnapshot(f, installedVideos.slice(0, 1));
 async function rejectPreparation(message) {
  const request = f.request('videoprepare', {pack_id: pack.id, expected_revision: (await store.read()).revision, decoder_handoff: true});
  await assert.rejects(f.host.handle(request), message);
  await assert.rejects(fs.stat(path.join(f.runtimeDir, '.fanservice-video-command.' + request.nonce)), {code: 'ENOENT'});
  assert.deepEqual((await store.read()).pins, {});
 }
 await rejectPreparation(/lacks a complete saved snapshot/);
 failure = 'denied';
 await rejectPreparation(/Permission denied/);
 failure = 'replacement';
 await rejectPreparation(/must confirm this library/);
});

test('native video retains its saved generation until the original session ends', {timeout: 5000}, async t => {
 let offline = false;
 const f = await videoFixture(t, async (url, {method}) => {
  if (String(url).includes('/resolve')) return json({library_id: pack.library_id, media: resolvedVideos});
  if (method === 'HEAD') return new Response(null, {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
  if (offline) throw Object.assign(new Error('Server exited'), {code: 'ECONNREFUSED'});
  return new Response('live', {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
 });
 t.after(() => f.host.closeVideoRelay());
 const store = await f.host.store(await f.host.context());
 const manifest = {library_id: pack.library_id, media: installedVideos.map(item => ({
  ...item, tags: ['slow'], url: `/api/media/${item.id}/stream`,
 }))};
 const snapshot = await store.downloadSnapshot(pack.id, {manifest, origin: 'http://127.0.0.1:42169',
  fetch: async () => new Response('cached'), expectedRevision: 1});
 const {plan, urls} = await issueVideoCommand(f, 2);
 const status = path.join(f.runtimeDir, '.fanservice-video-status');
 f.state.video_session = plan.session_id;
 await f.pulse();
 await f.host.reapVideo();
 await assert.rejects(fs.stat(status), {code: 'ENOENT'});
 await assert.rejects(f.call('sessionrelease', {session_id: plan.session_id}), /still holds/);
 await f.call('snapshotdelete', {pack_id: pack.id});
 assert.equal((await store.read()).pins[plan.session_id].generation, snapshot.generation);
 offline = true;
 const cached = await fetch(urls[0] + '/open/1', {headers: {Range: 'bytes=1-3'}});
 assert.equal(cached.status, 206);
 assert.equal(await cached.text(), 'ach');
 await f.host.reapVideo();
 const savedNotice = `${plan.session_id}\n1000\nsaved\n`;
 assert.equal(await fs.readFile(status, 'utf8'), savedNotice);
 offline = false;
 assert.equal(await (await fetch(urls[0] + '/open/1')).text(), 'cached');
 assert.equal((await fetch(urls[0] + '/open/2', {method: 'HEAD'})).status, 200);
 await f.host.reapVideo();
 assert.equal(await fs.readFile(status, 'utf8'), savedNotice);
 assert.equal(await (await fetch(urls[0] + '/open/2')).text(), 'live');
 assert.equal(await (await fetch(urls[0] + '/open/1')).text(), 'cached');
 await f.host.reapVideo();
 assert.equal(await fs.readFile(status, 'utf8'), `${plan.session_id}\n1000\nreconnected\n`);
 delete f.state.video_session;
 await f.pulse();
 await f.host.reapVideo();
 assert.equal(await fs.readFile(status, 'utf8'), `${plan.session_id}\n1000\nclear\n`);
 assert.equal((await store.read()).pins[plan.session_id], undefined);
 await assert.rejects(fs.stat(snapshot.media[0].path), {code: 'ENOENT'});
 assert.equal((await fetch(urls[0] + '/open/3')).status, 404);
});

test('decoder command streams only frozen, currently authorized video members', {timeout: 5000}, async t => {
 const f = await videoFixture(t, async (url, {headers, method}) => {
  if (String(url).includes('/resolve')) return json({library_id: pack.library_id, media: resolvedVideos});
  assert.equal(headers[VIDEO_LIBRARY_HEADER], pack.library_id);
  if (method === 'HEAD') return new Response(null, {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
  assert.equal(new URL(url).pathname, '/api/media/112/stream');
  assert.equal(headers.range, 'bytes=1-2');
  return new Response('ab', {status: 206, headers: {'content-range': 'bytes 1-2/10', [VIDEO_LIBRARY_HEADER]: pack.library_id}});
 });
 t.after(() => f.host.closeVideoRelay());
 const inactive = await issueVideoCommand(f);
 assert.equal((await fetch(inactive.urls[0])).status, 410);
 const {plan, urls} = await issueVideoCommand(f);
 f.state.video_session = plan.session_id;
 // Closing the panel renews its generation while the original profile remains selected.
 f.state.generation++;
 f.state.epoch = '123-2';
 await f.pulse();
 const video = await fetch(urls[0], {headers: {Range: 'bytes=1-2'}});
 assert.equal(video.status, 206);
 assert.equal(await video.text(), 'ab');
 assert.equal((await fetch(urls[0].replace(/112$/, '113'))).status, 404);
 f.state.native_catalog.packs[0].enabled = false;
 await f.pulse();
 assert.equal((await fetch(urls[0])).status, 410);
 assert.equal((await fetch(urls[0])).status, 404);
});

test('changing native profiles cancels a pending decoder range before returning bytes', {timeout: 5000}, async t => {
 const began = Promise.withResolvers();
 const upstream = Promise.withResolvers();
 const f = await videoFixture(t, async (url, {signal, method}) => {
  if (String(url).includes('/resolve')) return json({library_id: pack.library_id, media: resolvedVideos});
  if (method === 'HEAD') return new Response(null, {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
  began.resolve(signal);
  return upstream.promise;
 });
 t.after(() => f.host.closeVideoRelay());
 const {plan, urls} = await issueVideoCommand(f);
 f.state.video_session = plan.session_id;
 await f.pulse();
 const pending = fetch(urls[1], {headers: {Range: 'bytes=0-'}});
 const signal = await began.promise;
 f.state.save_address = '999';
 await f.pulse();
 upstream.resolve(new Response('late bytes', {status: 206, headers: {'content-range': 'bytes 0-9/10'}}));
 assert.equal((await pending).status, 410);
 assert.equal(signal.aborted, true);
 assert.equal((await fetch(urls[1])).status, 404);
});

test('a heartbeat replaced during an open is checked again without losing its lease', async t => {
 const f = await videoFixture(t, async (url, {method}) => {
  if (String(url).includes('/resolve')) return json({library_id: pack.library_id, media: resolvedVideos});
  return new Response(method === 'HEAD' ? null : 'live', {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
 });
 t.after(() => f.host.closeVideoRelay());
 const {plan, urls} = await issueVideoCommand(f);
 f.state.video_session = plan.session_id;
 await f.pulse();
 const context = f.host.context.bind(f.host);
 let replacements = 1;
 f.host.context = async () => {
  if (replacements-- > 0) throw Object.assign(Error('Fixture heartbeat was replaced.'), {code: 'FANSERVICE_IPC_REPLACED'});
  return context();
 };
 assert.equal(await (await fetch(urls[0] + '/open/1')).text(), 'live');
 f.state.save_address = '303';
 await f.pulse();
 assert.equal((await fetch(urls[0] + '/open/2')).status, 410);
});

test('late native heartbeat blocks video bytes and can recover before lease expiry', async t => {
 let reads = 0;
 const f = await videoFixture(t, async (url, {method}) => {
  if (String(url).includes('/resolve')) return json({library_id: pack.library_id, media: resolvedVideos});
  if (method === 'GET') reads++;
  return new Response(method === 'HEAD' ? null : 'live', {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
 });
 t.after(() => f.host.closeVideoRelay());
 const {plan, urls} = await issueVideoCommand(f);
 f.state.video_session = plan.session_id;
 await f.pulse();
 assert.equal(await (await fetch(urls[0] + '/open/1')).text(), 'live');

 f.state.updated_at = 996;
 await f.pulse();
 await f.host.reapVideo();
 const late = await fetch(urls[0] + '/open/2');
 assert.equal(late.status, 503);
 assert.equal(await late.text(), '');
 assert.equal(reads, 1);
 await assert.rejects(f.call('companionread'), /stale or invalid/);

 f.state.updated_at = 1000;
 await f.pulse();
 assert.equal(await (await fetch(urls[0] + '/open/3')).text(), 'live');
 assert.equal(reads, 2);

 f.state.updated_at = 994;
 await f.pulse();
 assert.equal((await fetch(urls[0] + '/open/4')).status, 410);
 assert.equal((await fetch(urls[0] + '/open/5')).status, 404);
 assert.equal(reads, 2);
});

test('a heartbeat unlinked after opening is retried, while a hardlinked heartbeat revokes the lease', async t => {
 const f = await videoFixture(t, async (url, {method}) => {
  if (String(url).includes('/resolve')) return json({library_id: pack.library_id, media: resolvedVideos});
  return new Response(method === 'HEAD' ? null : 'live', {headers: {[VIDEO_LIBRARY_HEADER]: pack.library_id}});
 });
 t.after(() => f.host.closeVideoRelay());
 const {plan, urls} = await issueVideoCommand(f);
 f.state.video_session = plan.session_id;
 await f.pulse();

 const heartbeat = path.join(f.runtimeDir, '.fanservice-companion.state');
 const incoming = path.join(f.runtimeDir, 'replacement-heartbeat');
 await fs.writeFile(incoming, JSON.stringify(f.state));
 const open = fs.open;
 let replaced = false;
 fs.default.open = async (file, ...args) => {
  const handle = await open(file, ...args);
  if (file !== heartbeat || replaced) return handle;
  try {
   replaced = true;
   await fs.unlink(heartbeat);
   await fs.rename(incoming, heartbeat);
   assert.equal((await handle.stat()).nlink, 0);
   return handle;
  } catch (error) {
   await handle.close();
   throw error;
  }
 };
 syncBuiltinESMExports();
 let response;
 try {
  response = await fetch(urls[0] + '/open/1');
 } finally {
  fs.default.open = open;
  syncBuiltinESMExports();
 }
 assert.equal(replaced, true);
 assert.equal(response.status, 200);
 assert.equal(await response.text(), 'live');

 await fs.link(heartbeat, path.join(f.runtimeDir, 'duplicate-heartbeat-link'));
 const blocked = await fetch(urls[0] + '/open/2');
 assert.equal(blocked.status, 410);
 assert.equal(await blocked.text(), '');
 assert.equal((await fetch(urls[0] + '/open/3')).status, 404);
});

test('the gameplay heartbeat publishes and clears a confirmed Server wait', {timeout: 5000}, async t => {
 let finish;
 const f = await videoFixture(t, async (url, {method}) => {
  if (String(url).includes('/resolve')) return json({library_id: pack.library_id, media: resolvedVideos});
  const headers = {[VIDEO_LIBRARY_HEADER]: pack.library_id};
  if (method === 'HEAD') return new Response(null, {headers});
  const body = new ReadableStream({start(controller) {
   controller.enqueue(Buffer.from('part '));
   finish = () => { controller.enqueue(Buffer.from('done')); controller.close(); };
  }});
  return new Response(body, {headers});
 });
 t.after(() => f.host.closeVideoRelay());
 const {plan, urls} = await issueVideoCommand(f);
 const status = path.join(f.runtimeDir, '.fanservice-video-status');
 f.state.video_session = plan.session_id;
 await f.pulse();
 const response = await fetch(urls[0] + '/open/1');
 const body = response.text();
 await delay(800);
 await f.host.reapVideo();
 assert.equal(await fs.readFile(status, 'utf8'), `${plan.session_id}\n1000\nwaiting\n`);
 finish();
 assert.equal(await body, 'part done');
 await f.host.reapVideo();
 assert.equal(await fs.readFile(status, 'utf8'), `${plan.session_id}\n1000\nclear\n`);
});

test('the decoder does not publish a command for a Server that cannot bind the media response', async t => {
 const f = await videoFixture(t, async url => String(url).includes('/resolve') ?
  json({library_id: pack.library_id, media: resolvedVideos}) : new Response(null));
 t.after(() => f.host.closeVideoRelay());
 const request = f.request('videoprepare', {pack_id: pack.id, expected_revision: 1, decoder_handoff: true});
 await assert.rejects(f.host.handle(request), /must confirm this library/);
 await assert.rejects(fs.stat(path.join(f.runtimeDir, '.fanservice-video-command.' + request.nonce)), {code: 'ENOENT'});
});

test('native soundtrack accepts accents and rejects unsupported recording-bound maps before commands',async t=>{
 let manifest=structuredClone(music);manifest.beatmap.beats[0].type='accent';const f=await fixture(t,async()=>json(manifest));
 const prepared=await f.call('musicprepare',{track_id:1});const lines=(await fs.readFile(path.join(f.runtimeDir,'.fanservice-music-command.'+prepared.command_nonce),'utf8')).split('\n');
 assert.equal(lines[0],'FANSERVICE_MUSIC_2');assert.equal(Number(lines[5]),music.duration);assert.equal(JSON.parse(lines.slice(6).join('\n')).beats[0].type,'accent');
 for(const change of [m=>m.beatmap.beats=[],m=>m.beatmap.meta.bpm=401,m=>m.beatmap.meta.offset=1,m=>m.beatmap.events=[{time:1,type:'text',value:{bad:true}}]]){
  manifest=structuredClone(music);change(manifest);await assert.rejects(f.call('musicprepare',{track_id:1}),/invalid confirmed|metadata|event/i);
 }
});

test('native snapshot authorization requires the exact bridge receipt and retains snapshots on failure',async t=>{
 let fail=false;const f=await fixture(t,async url=>{if(String(url).includes('/resolve'))return json({library_id:'library-one',media:[{id:1,type:'image',file:'neutral.png',tags:['slow'],url:'/api/media/1'}]});return fail?new Response('failed',{status:503}):new Response('synthetic',{headers:{'content-length':'9'}});});await f.call('definitions',{expected_revision:0,packs:[pack]});await f.call('snapshotdownload',{pack_id:pack.id,expected_revision:1});const first=await f.call('companionread');fail=true;await assert.rejects(f.call('snapshotdownload',{pack_id:pack.id,expected_revision:first.revision}),/HTTP 503/);assert.deepEqual((await f.call('companionread')).snapshots,first.snapshots);
 f.state.native_catalog.packs[0].owned=false;await f.pulse();await assert.rejects(f.call('snapshotdelete',{pack_id:pack.id}),/Purchase/);
});
test('worker refuses unknown operations and linked roots',async t=>{
 const f=await fixture(t);await assert.rejects(f.call('purchase',{unlock_points:999}),/Unsupported/);const linked=path.join(f.base,'linked');await fs.symlink(f.runtimeDir,linked,process.platform==='win32'?'junction':'dir');await assert.rejects(new NativeCompanionHost({verifyBuild:false,runtimeDir:linked,gameRoot:f.gameRoot,storeRoot:path.join(f.base,'another')}).initialize(),/links/);
});

test('v005 saves images and videos only from responses that confirm the selected library', async t => {
 const selection = {ids: [1, 2], rules: []};
 const manifest = {library_id: pack.library_id, media: [
  {id: 1, type: 'image', file: 'neutral.png', tags: [], url: '/api/media/1/stream'},
  {id: 2, type: 'video', file: 'neutral.mp4', tags: [], url: '/api/media/2/stream'},
 ]};
 let videoLibrary = pack.library_id;
 const requested = [];
 const f = await fixture(t, async (url, {headers} = {}) => {
  const route = new URL(url).pathname;
  if (route.endsWith('/resolve')) return json(manifest);
  requested.push(route);
  assert.equal(headers[VIDEO_LIBRARY_HEADER], pack.library_id);
  const library = route === '/api/media/1/stream' ? pack.library_id : videoLibrary;
  return new Response('neutral bytes', {headers: library ? {[VIDEO_LIBRARY_HEADER]: library} : {}});
 }, {buildId: 'v0051-hotfix-public-a8f46896'});
 await f.call('definitions', {expected_revision: 0, packs: [{...pack, selection}]});
 const saved = await f.call('snapshotdownload', {pack_id: pack.id, expected_revision: 1});
 const first = await f.call('companionread');
 assert.deepEqual(saved.media.map(item => item.type), ['image', 'video']);
 assert.deepEqual(requested, ['/api/media/1/stream', '/api/media/2/stream']);
 const directory = path.dirname(saved.media[0].path);
 for (const library of ['replacement-library', null]) {
  videoLibrary = library;
  await assert.rejects(f.call('snapshotdownload', {pack_id: pack.id, expected_revision: first.revision}),
   /did not confirm the selected Server library/);
  assert.deepEqual((await f.call('companionread')).snapshots, first.snapshots);
  assert.deepEqual(await fs.readdir(path.dirname(directory)), [saved.generation]);
  assert.equal(await fs.readFile(saved.media[0].path, 'utf8'), 'neutral bytes');
 }
 const before = requested.length;
 manifest.media[0].url = '/api/media/2/stream';
 await assert.rejects(f.call('snapshotdownload', {pack_id: pack.id, expected_revision: first.revision}),
  /does not match its Server media ID/);
 assert.equal(requested.length, before);
});


test('sync secrets are sealed, authenticated, bound to context and one-use',async t=>{
 const f=await fixture(t);const connection={id:'fixture',key:'a'.repeat(64),revision:0};
 await assert.rejects(f.host.handle(f.request('syncconfigure',connection)),/sealed transport/);
 const exchange=await f.call('synchandshake'),sealed=await sealConnection(exchange,connection);assert.equal(JSON.stringify(sealed).includes(connection.key),false);assert.equal(sealed.key,undefined);
 await f.host.handle(f.request('syncconfigure',sealed));await assert.rejects(f.host.handle(f.request('syncconfigure',sealed)),/stale/);
 const another=await f.call('synchandshake'),tampered=await sealConnection(another,connection);tampered.ciphertext=Buffer.alloc(Buffer.from(tampered.ciphertext,'base64').length).toString('base64');await assert.rejects(f.host.handle(f.request('syncconfigure',tampered)),/authentication/);
 const old=await f.call('synchandshake'),pending=await sealConnection(old,connection);f.state.slot='NewSlot';f.state.generation++;await f.pulse();await assert.rejects(f.host.handle(f.request('syncconfigure',pending)),/stale/);assert.equal((await f.call('companionread')).sync,null);
});


test('native stop acknowledgements release only matching pins after worker restart and profile change',async t=>{
 const f=await fixture(t,async url=>String(url).includes('/resolve')?json({library_id:'library-one',media:[{id:1,type:'image',file:'sample.png',tags:['slow'],url:'/api/media/1'}]}):String(url).includes('/manifest')?json(music):new Response('neutral',{headers:{'content-length':'7'}}));
 await f.call('definitions',{expected_revision:0,packs:[pack]});await f.call('snapshotdownload',{pack_id:pack.id,track_id:1,expected_revision:1});const prepared=await f.call('musicprepare',{pack_id:pack.id});
 const packet=await fs.readFile(path.join(f.runtimeDir,'.fanservice-music-command.'+prepared.command_nonce),'utf8'),file=new URL(decodeURIComponent(packet.split('\n')[4]));await f.call('snapshotdelete',{pack_id:pack.id});assert.ok((await fs.stat(file)).size>0);
 const restarted=await new NativeCompanionHost({verifyBuild:false,runtimeDir:f.runtimeDir,gameRoot:f.gameRoot,storeRoot:path.join(f.base,'data'),now:()=>1000}).initialize();assert.equal(restarted.sessions.size,1);
 f.state.slot='OtherProfile';f.state.generation++;f.state.stopped_music=['999-99'];await f.pulse();await restarted.reapStopped();assert.ok((await fs.stat(file)).size>0);
 f.state.stopped_music=[prepared.command_nonce];await f.pulse();await restarted.reapStopped();assert.equal(restarted.sessions.size,0);await assert.rejects(fs.stat(file),{code:'ENOENT'});assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.runtimeDir,'.fanservice-music-sessions.json'),'utf8')),{});
});


test('helper shutdown is scoped to its own lock token and cleans its readiness files',async t=>{
 const f=await fixture(t),controller=new AbortController(),running=f.host.run({signal:controller.signal});
 try{
  const lock=path.join(f.runtimeDir,'.fanservice-companion.host.lock'),ready=path.join(f.runtimeDir,'.fanservice-companion.ready');let owner;
  for(let attempt=0;attempt<100;attempt++){try{owner=await fs.readFile(ready,'utf8');break;}catch{await new Promise(resolve=>setTimeout(resolve,10));}}
  assert.match(owner,/^[a-f0-9]{32}$/);const stop=path.join(f.runtimeDir,'.fanservice-companion.shutdown');await fs.writeFile(stop,'FANSERVICE_COMPANION_STOP_1\n'+'0'.repeat(32));await new Promise(resolve=>setTimeout(resolve,300));assert.equal(await fs.readFile(lock,'utf8'),owner);assert.ok(await fs.stat(stop));
  await fs.writeFile(stop,'FANSERVICE_COMPANION_STOP_1\n'+owner);await running;await assert.rejects(fs.stat(lock),{code:'ENOENT'});await assert.rejects(fs.stat(ready),{code:'ENOENT'});await assert.rejects(fs.stat(stop),{code:'ENOENT'});
 }finally{controller.abort();await running;}
});


test('large definitions use bounded ordered frames and preserve data on incomplete transfer',async t=>{
 const f=await fixture(t),packs=Array.from({length:40},(_,index)=>({...pack,id:'custom:large-'+index,description:'x'.repeat(2000)})),bytes=Buffer.from(JSON.stringify(packs));assert.ok(bytes.length>65536);
 const upload=await f.call('definitionsbegin',{expected_revision:0,bytes:bytes.length});await assert.rejects(f.call('definitionschunk',{upload_token:upload.upload_token,offset:10,chunk:bytes.subarray(0,100).toString('base64')}),/out of order/);
 for(let offset=0;offset<bytes.length;offset+=24576)await f.call('definitionschunk',{upload_token:upload.upload_token,offset,chunk:bytes.subarray(offset,offset+24576).toString('base64')});await f.call('definitionscommit',{upload_token:upload.upload_token});assert.equal((await f.call('companionread')).packs.length,40);
 const incomplete=await f.call('definitionsbegin',{expected_revision:1,bytes:2});await assert.rejects(f.call('definitionscommit',{upload_token:incomplete.upload_token}),/incomplete/);assert.equal((await f.call('companionread')).revision,1);
});
