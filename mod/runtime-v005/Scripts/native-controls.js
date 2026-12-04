(function(){
 'use strict';
 const transport=globalThis.FanserviceNativeTransport;
 if(!transport||typeof transport.request!=='function'||typeof transport.epoch!=='string'||!transport.epoch)return;
 const epoch=transport.epoch;
 if(globalThis.FanserviceNativeControls?.epoch===epoch)return;
 globalThis.FanserviceNativeControls?.revoke();
 if(globalThis.__fanserviceNativeSaved===true&&document.querySelector('#saved-videos')){
  const status=document.querySelector('#saved-status');
  const select=document.querySelector('#saved-packs');
  const prepare=document.querySelector('#saved-prepare');
  let revoked=false;
  const active=()=>!revoked&&globalThis.FanserviceNativeTransport===transport;
  const savedPacks=state=>state.packs.filter(pack=>state.snapshots[pack.id]?.library_id===pack.library_id);
  globalThis.FanserviceNativeControls={epoch,revoke(){revoked=true;select.disabled=prepare.disabled=true;}};
  if(globalThis.__fanserviceNativeVideo!==true){status.textContent='Native video is unavailable.';return;}
  (async()=>{
   try{
    const state=await transport.request('companionread',{});
    if(!active())return;
    const packs=savedPacks(state);
    for(const pack of packs){
     const option=document.createElement('option');option.value=pack.id;option.textContent=pack.name;select.append(option);
    }
    status.textContent=packs.length?'Choose a pack enabled in original Unlocks.':'No saved video packs for this profile.';
    select.disabled=prepare.disabled=packs.length===0;
   }catch(error){if(active())status.textContent=error.message;}
  })();
  prepare.onclick=async()=>{
   if(prepare.disabled||!active())return;
   const id=select.value;
   select.disabled=prepare.disabled=true;
   status.textContent='Preparing the next round…';
   try{
    const state=await transport.request('companionread',{});
    if(!active())return;
    if(!savedPacks(state).some(pack=>pack.id===id))throw Error('The saved copy changed. Reopen Saved videos.');
    await transport.request('videoprepare',{pack_id:id,expected_revision:state.revision,decoder_handoff:true});
    if(active())status.textContent='Ready. Press Back, then start a session from the original menu.';
   }catch(error){if(active())status.textContent=error.message;}
   finally{if(active())select.disabled=prepare.disabled=false;}
  };
  return;
 }
 const library=document.querySelector('#library');
 if(!library)return;
 if(document.head&&document.documentElement?.classList){
  document.documentElement.classList.add('fanservice-game');
  if(!document.querySelector('#fanservice-game-style')){
   const style=document.createElement('style');style.id='fanservice-game-style';
   style.textContent=`
html.fanservice-game{color-scheme:dark;--panel:#090909;--accent:#fff;background:#000}
.fanservice-game body{background:#050505;color:#fff;font:17px Rajdhani,Arial,sans-serif;padding-bottom:76px;border:2px solid #fff;min-height:100vh}
.fanservice-game header{background:#000;padding:20px 26px 15px;border-bottom:0;gap:12px;justify-content:flex-start}.fanservice-game header>div{margin-right:auto}
.fanservice-game header strong,.fanservice-game h1,.fanservice-game h2,.fanservice-game h3{font-family:Orbitron,'Arial Black',Arial,sans-serif;font-weight:900;text-transform:uppercase;letter-spacing:.035em;color:#fff}
.fanservice-game header strong{font-size:30px}.fanservice-game header span,.fanservice-game #connection,.fanservice-game #shopkeeper{display:none}
.fanservice-game button{background:#000!important;background-image:none!important;color:#fff!important;border:1px solid #ddd;border-radius:0;box-shadow:none;filter:none;font:800 13px Orbitron,'Arial Black',Arial,sans-serif;letter-spacing:.035em;text-transform:uppercase;min-height:39px;padding:10px 17px;transition:background .12s,color .12s}
.fanservice-game button:hover,.fanservice-game button[aria-selected=true]{background:#fff!important;color:#000!important;filter:none;border-color:#fff}
.fanservice-game button:disabled{opacity:.4}.fanservice-game button:focus-visible,.fanservice-game input:focus-visible,.fanservice-game select:focus-visible,.fanservice-game summary:focus-visible{outline:2px solid #59cfff;outline-offset:3px}
.fanservice-game nav{padding:0 26px 15px;gap:0;border-bottom:1px solid #666}.fanservice-game nav button{border:0;border-bottom:3px solid transparent;background:transparent;color:#aaa;padding:13px 24px}
.fanservice-game nav button[aria-selected=true]{color:#fff!important;background:transparent!important;border-bottom-color:#fff;outline:0}.fanservice-game nav button:hover{color:#fff!important;background:#222!important}.fanservice-game #tab-library::before,.fanservice-game #unlocks::before{display:none}
.fanservice-game main{padding:16px 26px 28px}.fanservice-game #status{margin:12px 26px;color:#ddd;min-height:0}.fanservice-game #status:empty{display:none}
.fanservice-game input,.fanservice-game select,.fanservice-game textarea{background:#111;color:#fff;border:1px solid #777;border-radius:0;font:17px Rajdhani,Arial,sans-serif;padding:10px 12px}
.fanservice-game input[type=checkbox]{accent-color:#fff}.fanservice-game label{color:#ddd;font-weight:600}.fanservice-game small{color:#aaa}
.fanservice-game input::file-selector-button{background:#000;color:#fff;border:1px solid #ddd;border-radius:0;font:700 11px Orbitron,Arial,sans-serif;text-transform:uppercase;padding:8px 12px;margin-right:12px;cursor:pointer}
.fanservice-game h2{font-size:21px;margin:0 0 15px}.fanservice-game h3{font-size:16px}
.fanservice-game #archive-controls{margin:18px 26px 0;padding:16px 18px;border:1px solid #666;display:grid;grid-template-columns:1fr auto;gap:12px;align-items:end}
.fanservice-game #archive-controls h2{grid-column:1/-1;font-size:16px;margin:0}.fanservice-game #archive-controls>p{display:none}.fanservice-game #archive-controls label{margin:0}
.fanservice-game details{background:#000;border:1px solid #777;border-radius:0;padding:15px 18px;margin:0 0 20px}.fanservice-game summary{font:800 14px Orbitron,'Arial Black',Arial,sans-serif;text-transform:uppercase;letter-spacing:.04em;cursor:pointer;padding:3px 0}
.fanservice-game details[open]>summary{border-bottom:1px solid #555;padding-bottom:14px;margin-bottom:12px}.fanservice-game details p{color:#bbb;line-height:1.45}
.fanservice-game details label{margin:12px 0}.fanservice-game details button{margin:3px 5px 3px 0}
.fanservice-game .grid{gap:14px;grid-template-columns:repeat(auto-fill,minmax(175px,1fr))}.fanservice-game .tile{background:#080808;border:1px solid #777;border-radius:0;padding:8px}.fanservice-game .tile:has(input:checked){border-color:#fff;outline:1px solid #fff}.fanservice-game .tile img,.fanservice-game .tile video{background:#000;height:150px}.fanservice-game .tile button{font-size:10px;width:100%}
.fanservice-game #local-controls{border:1px solid #555;border-radius:0;background:#090909;margin:15px 0;padding:14px}.fanservice-game .toolbar{gap:10px}
.fanservice-game footer{background:#000;border-top:1px solid #fff;padding:12px 26px;min-height:66px}.fanservice-game footer span{font-weight:600;color:#bbb}
.fanservice-game dialog{background:#000;border:2px solid #fff;border-radius:0;padding:24px;color:#fff;box-shadow:0 16px 60px #000c}.fanservice-game dialog::backdrop{background:#000c}.fanservice-game .pack{border-bottom:1px solid #666;padding:18px 0}
@media(max-width:750px){.fanservice-game header strong{font-size:22px}.fanservice-game header,.fanservice-game main,.fanservice-game footer{padding-left:16px;padding-right:16px}.fanservice-game #archive-controls{margin-left:16px;margin-right:16px;grid-template-columns:1fr}.fanservice-game nav{padding-left:16px;padding-right:16px}.fanservice-game button{font-size:11px;padding:10px 12px}}
@media(prefers-reduced-motion:reduce){.fanservice-game button{transition:none}}
`;
   document.head.append(style);
  }
  const heading=document.querySelector('header strong');if(heading)heading.textContent='Fanservice';
  for(const [selector,label]of [['#tab-library','Library'],['#tab-organization','Collections'],['#connection-setup','Server'],['#unlocks','Pack drafts'],['#archive-controls h2','Import pack'],['#unlocks-dialog h2','Pack drafts'],['#save-pack','Save pack'],['#local-import','Add selected files']]){const element=document.querySelector(selector);if(element)element.textContent=label;}
  for(const [selector,label]of [['#local-controls','Add local media'],['#archive-controls','Import pack archive']]){
   const section=document.querySelector(selector);
   if(section&&!section.parentElement?.hasAttribute('data-native-drawer')){
    const drawer=document.createElement('details'),caption=document.createElement('summary');
    drawer.setAttribute('data-native-drawer','');caption.textContent=label;drawer.append(caption,section);library.append(drawer);
   }
  }
  const localLabel=document.querySelector('#local-controls label');if(localLabel?.firstChild?.nodeType===3)localLabel.firstChild.textContent='Images and videos from this PC';
 }
 const panel=document.createElement('details'),title=document.createElement('summary'),message=document.createElement('p'),packs=document.createElement('div'),controls=document.createElement('div');
 title.textContent='Game music, saved packs and sync';panel.append(title,message,controls,packs);library.prepend(panel);
 let current=null,closed=false,connectionForExport=null,monitor,reviewPanel=null;
 const privateFields=new Set();
 const active=()=>!closed&&globalThis.FanserviceNativeTransport===transport&&transport.epoch===epoch;
 function revoke(){if(closed)return;closed=true;clearInterval(monitor);connectionForExport=null;current=null;for(const field of privateFields)field.value='';panel.replaceChildren();panel.remove();globalThis.removeEventListener('pagehide',revoke);}
 function ensure(){if(!active()){revoke();throw Error('The game connection changed. Reopen fanservice to continue.');}}
 async function request(action,payload={}){ensure();const result=await transport.request(action,payload);ensure();return result;}
 function show(value){if(active())message.textContent=String(value);else revoke();}
 const text=(tag,value)=>{const element=document.createElement(tag);element.textContent=value;return element;};
 function button(label,fn,parent=controls){const element=text('button',label);element.type='button';element.onclick=async()=>{if(!active()){revoke();return;}element.disabled=true;try{await fn();}catch(error){show(error.message);}finally{element.disabled=false;}};parent.append(element);return element;}
 function renderReview(preview){
  reviewPanel?.remove();reviewPanel=document.createElement('section');reviewPanel.setAttribute('aria-label','Per-pack synchronization review');
  reviewPanel.append(text('h3',`Review remote revision ${preview.remote_revision}`));
  const local=new Map((preview.local_packs||[]).map(pack=>[pack.id,pack])),remote=new Map(preview.packs.map(pack=>[pack.id,pack])),ids=[...new Set([...local.keys(),...remote.keys()])].sort(),rows=[];
  for(const id of ids){const before=local.get(id),after=remote.get(id);if(before&&after&&JSON.stringify(before)===JSON.stringify(after))continue;
   const row=document.createElement('article'),title=text('h3',before?.name||after?.name||id),summary=text('p',before&&after?'Both devices changed this pack. Choose the version to keep.':before?'This pack exists only on this game profile.':'This pack exists only in the downloaded profile.');
   const describe=pack=>pack?`${pack.name} · ${pack.selection.ids.length} fixed IDs · ${pack.selection.rules.length} live rules · ${pack.unlock_cost} UP`:'Pack absent';row.append(title,summary,text('p','This game: '+describe(before)),text('p','Downloaded: '+describe(after)));
   const label=text('label','Keep for this game'),select=document.createElement('select');select.dataset.packId=id;const option=(name,value)=>{const item=text('option',name);item.value=value;select.append(item);};option('Choose a version…','');if(before)option('This game version','local');if(after)option('Downloaded version','remote');if(before&&!after)option('Remove this pack','remove');if(after&&!before)option('Skip this pack','skip');label.append(select);row.append(label);reviewPanel.append(row);rows.push(select);
  }
  if(!rows.length)reviewPanel.append(text('p','The profiles have no pack differences.'));
  button('Cancel review',async()=>{reviewPanel?.remove();reviewPanel=null;show('Review cancelled. No definitions changed.');},reviewPanel);
  button('Apply reviewed choices',async()=>{const choices={};for(const select of rows){if(!select.value)throw Error('Choose a version for every pack difference before applying.');choices[select.dataset.packId]=select.value;}ensure();const result=await request('syncapply',{preview_token:preview.preview_token,expected_revision:preview.local_revision,choices});reviewPanel?.remove();reviewPanel=null;await refresh();show(`Reviewed choices applied from remote revision ${result.sync_revision}. Game purchases and progress stayed unchanged.`);},reviewPanel);
  controls.append(reviewPanel);
 }
 function input(label,type='text'){const row=text('label',label),field=document.createElement('input');field.type=type;row.append(field);controls.append(row);return field;}
 const track=input('Server soundtrack ID','number');track.min='1';track.step='1';track.value='1';
 const syncId=input('Sync connection ID'),syncKey=input('Sync key','password');syncKey.autocomplete='off';privateFields.add(syncKey);
 function trackId(){const value=String(track.value).trim();if(!/^[1-9][0-9]*$/.test(value)||!Number.isSafeInteger(Number(value)))throw Error('Choose a positive soundtrack ID.');return Number(value);}
 function sameServer(){if(globalThis.FanserviceStore&&new URL(FanserviceStore.server()).origin!==current.server_origin)throw Error('Connect to the game’s configured Server first.');}
 show('Purchases and Enable/Disable stay in the original Unlocks menu. Delivered music plays from Playlist.');
 async function configure(connection){
  ensure();if(!crypto.subtle)throw Error('Secure sync requires HTTPS or a loopback connection.');
  const exchange=await request('synchandshake'),from64=value=>Uint8Array.from(atob(value),byte=>byte.charCodeAt(0)),to64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),peer=await crypto.subtle.importKey('raw',from64(exchange.public_key),{name:'ECDH',namedCurve:'P-256'},false,[]);
  const bits=await crypto.subtle.deriveBits({name:'ECDH',public:peer},pair.privateKey,256),key=await crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',bits),'AES-GCM',false,['encrypt']),iv=crypto.getRandomValues(new Uint8Array(12));
  const cleartext=new TextEncoder().encode(JSON.stringify(connection));let ciphertext;
  try{ensure();ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(exchange.handshake_token)},key,cleartext);}finally{cleartext.fill(0);}
  return request('syncconfigure',{handshake_token:exchange.handshake_token,public_key:to64(await crypto.subtle.exportKey('raw',pair.publicKey)),iv:to64(iv),ciphertext:to64(ciphertext)});
 }
 async function saveSnapshot(pack,track){
  sameServer();
  const payload={pack_id:pack.id,expected_revision:current.revision};
  if(track!==undefined)payload.track_id=track;
  show(track===undefined?'Saving the selected media.':'Saving the selected media and soundtrack.');
  await request('snapshotdownload',payload);
  await refresh();
  show('Saved copy ready. Existing sessions keep their current files.');
 }
 async function refresh(){
  const next=await request('companionread');
  if(!next||!Number.isSafeInteger(next.revision)||next.revision<0||!next.binding||typeof next.binding.slot!=='string'||!Array.isArray(next.packs)||next.packs.length>128||!next.snapshots||typeof next.snapshots!=='object'||Array.isArray(next.snapshots)||!next.pins||typeof next.pins!=='object'||Array.isArray(next.pins))throw Error('The saved game profile is unavailable.');
  current=next;packs.replaceChildren();packs.append(text('p',`Game profile: ${current.binding.slot}.`));
  for(const pack of current.packs){
   if(!pack||typeof pack.id!=='string'||typeof pack.name!=='string')throw Error('A saved pack is unavailable.');
   const row=document.createElement('article');row.append(text('strong',pack.name));
   if(globalThis.__fanserviceNativeVideo===true)button('Use Server videos next session',async()=>{
    sameServer();show('Preparing the selected pack’s Server videos.');
    await request('videoprepare',{pack_id:pack.id,expected_revision:current.revision,decoder_handoff:true});
    await refresh();
    show('Server videos prepared. Go back and start a session from the original menu.');
   },row);
   button('Save media without soundtrack',()=>saveSnapshot(pack),row);
   button('Save pack with selected soundtrack',()=>saveSnapshot(pack,trackId()),row);
   if(current.snapshots[pack.id]){
    row.append(text('p','A saved copy is available on this PC.'));
    button('Remove saved copy',async()=>{await request('snapshotdelete',{pack_id:pack.id});await refresh();show('Saved copy removed. Files used by active sessions are retained.');},row);
   }
   packs.append(row);
  }
  const known=new Set(current.packs.map(pack=>pack.id));for(const id of Object.keys(current.snapshots))if(!known.has(id)){const row=document.createElement('article');row.append(text('strong','Saved offline copy kept for a pack removed by profile sync'),text('p',id));button('Delete saved copy',async()=>{await request('snapshotdelete',{pack_id:id});await refresh();},row);packs.append(row);}
  for(const id of Object.keys(current.pins))button('Release stopped session '+id,async()=>{if(!confirm('Release the saved files held for this stopped session? Keep them if the session is still running.'))return;ensure();await request('sessionrelease',{session_id:id});await refresh();},packs);
 }
 button('Refresh saved game profile',refresh);
 button('Save Server pack drafts',async()=>{
  if(!current)await refresh();
  sameServer();
  if(typeof profile!=='object'||!Array.isArray(profile.packs))throw Error('Open Pack drafts and load the current library first.');
  const bytes=new TextEncoder().encode(JSON.stringify(profile.packs));
  if(bytes.length<48000)await request('definitions',{expected_revision:current.revision,packs:profile.packs});
  else{
   const started=await request('definitionsbegin',{expected_revision:current.revision,bytes:bytes.length});
   for(let offset=0;offset<bytes.length;offset+=24576)await request('definitionschunk',{upload_token:started.upload_token,offset,chunk:btoa(String.fromCharCode(...bytes.subarray(offset,offset+24576)))});
   await request('definitionscommit',{upload_token:started.upload_token});
  }
  await refresh();show('Pack drafts saved for this game profile. Export the pack, close the game, and install the archive with the pack bridge. Reopen the game and use original Unlocks to enable a free pack or buy a priced pack.');
 });
 button('Deliver soundtrack to Playlist',async()=>{
  const id=trackId();if(!current)await refresh();sameServer();show('Preparing music for the original Playlist.');
  const result=await request('musicdeliver',{track_id:id,expected_revision:current.revision});
  if(typeof result?.title!=='string'||!result.title)throw Error('The game did not confirm a delivered soundtrack.');
  await refresh();show(`“${result.title}” saved. Open Start Game → Playlist → Manage. Refresh the library or restart the game to find newly delivered music.`);
 });
 button('Open original Playlist',async()=>{
  show('Opening the original Playlist.');
  const result=await request('openplaylist');
  if(!result||result.opened!==true)throw Error('The original Playlist did not open.');
  show('Original Playlist opened.');
 });
 button('Create sync connection',async()=>{
  const bytes=crypto.getRandomValues(new Uint8Array(32)),connection={id:crypto.randomUUID?crypto.randomUUID():'native-'+Date.now(),key:[...bytes].map(value=>value.toString(16).padStart(2,'0')).join(''),revision:0};
  await configure(connection);ensure();connectionForExport=connection;syncId.value=connection.id;syncKey.value='';await refresh();show('Sync connection created. Export it to connect another game profile.');
 });
 button('Export sync connection',async()=>{
  if(!connectionForExport)throw Error('Create or import a sync connection before exporting.');
  const area=document.createElement('textarea');area.readOnly=true;area.value=JSON.stringify({...connectionForExport,revision:current?.sync?.revision??connectionForExport.revision,kind:'fanservice-native-companion'},null,2);privateFields.add(area);area.setAttribute('aria-label','Private sync connection to copy');controls.append(area);area.select();show('Copy this private connection to the other game profile. Keep its key private.');
 });
 const importLabel=text('label','Import sync connection'),importFile=document.createElement('input');importFile.type='file';importFile.accept='application/json';privateFields.add(importFile);importLabel.append(importFile);controls.append(importLabel);
 importFile.onchange=async()=>{
  if(!active()){revoke();return;}
  try{
   const file=importFile.files[0];if(!file||file.size>10000)throw Error('Choose a sync connection JSON file smaller than 10 KB.');
   const connection=JSON.parse(await file.text());ensure();await configure({id:connection.id,key:connection.key,revision:connection.revision??0});ensure();connectionForExport=connection;syncId.value=connection.id;syncKey.value='';importFile.value='';await refresh();show('Sync connection imported. Review downloaded pack drafts before applying them.');
  }catch(error){show(error.message);}
 };
 button('Connect sync',async()=>{
  const connection={id:syncId.value.trim(),key:syncKey.value.trim(),revision:0};syncKey.value='';await configure(connection);ensure();connectionForExport=connection;await refresh();show('Sync connected. Purchases and game progress stay with the original game profile.');
 });
 button('Upload pack drafts',async()=>{if(!current)await refresh();const result=await request('syncupload',{expected_revision:current.revision});await refresh();show('Pack drafts uploaded at revision '+result.revision+'.');});
 button('Review downloaded pack drafts',async()=>{
  const preview=await request('syncpreview');renderReview(preview);show(`${preview.packs.length} downloaded definition(s). Compare each changed pack and choose a version before applying.`);
 });
 globalThis.FanserviceNativeControls={epoch,revoke};
 monitor=setInterval(()=>{if(!active())revoke();},500);globalThis.addEventListener('pagehide',revoke);
})();
