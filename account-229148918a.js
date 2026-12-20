
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp, increment, collection, addDoc, query, orderBy, limit, onSnapshot, runTransaction, where, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import { getDatabase, ref as rtdbRef, onValue, onDisconnect, set as rtdbSet, serverTimestamp as rtdbServerTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';

// Add your Firebase web-app settings here after creating a Firebase project.
const firebaseConfig = {
  apiKey: 'AIzaSyBwhigZzZRyYeClJGhLAXH21Ss69TxK1RU',
  authDomain: 'html-e02d0.firebaseapp.com',
  projectId: 'html-e02d0',
  storageBucket: 'html-e02d0.firebasestorage.app',
  messagingSenderId: '1033193814351',
  appId: '1:1033193814351:web:d4ef28294a3a5d5638ad3a',
  measurementId: 'G-P9CV2QX0PZ'
};
const configured = !Object.values(firebaseConfig).some(v => String(v).includes('PASTE_'));
const status = document.getElementById('auth-status');
const form = document.getElementById('auth-form');
const usernameField = document.getElementById('username-field');
const emailField = document.getElementById('email-field');
const usernameInput = document.getElementById('auth-username');
const emailInput = document.getElementById('auth-email');
const passwordInput = document.getElementById('auth-password');
const submit = document.getElementById('auth-submit');
const profileCard = document.getElementById('profile-card');
const authCard = document.getElementById('auth-card');
let mode = 'login', auth = null, db = null, rtdb = null, currentUser = null, sessionStarted = Date.now(), tick = null;
let presenceUnsubscribe=null, onlineUnsubscribe=null;
let sessionSeconds = 0;
let chatUnsubscribe=null;
const chatMessages=document.getElementById('chat-messages');
const chatForm=document.getElementById('chat-form');
const chatInput=document.getElementById('chat-input');
const chatSend=document.getElementById('chat-send');
const chatStatus=document.getElementById('chat-status');
const chatOnlineCount=document.getElementById('chat-online-count');
let chatUsername='Member';
const avatarPresets={initials:'Aa',moon:'🌙',star:'✦',bolt:'⚡',heart:'♥',cat:'🐈',alien:'👾',ghost:'👻',planet:'🪐',controller:'🎮'};
const avatarPreview=document.getElementById('profile-avatar'),avatarChoices=document.getElementById('avatar-options'),avatarFile=document.getElementById('avatar-file'),avatarSave=document.getElementById('avatar-save'),avatarStatus=document.getElementById('avatar-status');
let savedAvatar='initials',pendingAvatar='initials',avatarDirty=false,avatarBusy=false,avatarGeneration=0,avatarRequest=0;
function validAvatar(v){return typeof v==='string'&&(Object.prototype.hasOwnProperty.call(avatarPresets,v)||(v.length<=22000&&/^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)))?v:'initials';}
function paintAvatar(node,value,name){
 const v=validAvatar(value);node.replaceChildren();
 if(v.startsWith('data:image/')){const img=document.createElement('img');img.alt='';img.src=v;img.onerror=()=>{node.textContent=String(name||'M').slice(0,2).toUpperCase();};node.append(img);}
 else node.textContent=v==='initials'?String(name||'M').slice(0,2).toUpperCase():avatarPresets[v];
}
function updateAvatarEditor(){
 paintAvatar(avatarPreview,pendingAvatar,chatUsername);
 avatarChoices.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.avatar===pendingAvatar)));
 avatarSave.disabled=!currentUser||!avatarDirty||avatarBusy;
}
function chooseAvatar(value){pendingAvatar=validAvatar(value);avatarDirty=pendingAvatar!==savedAvatar;avatarStatus.textContent=avatarDirty?'Preview ready. Save to update your avatar.':'';updateAvatarEditor();}
Object.entries(avatarPresets).forEach(([key,symbol])=>{const b=document.createElement('button');b.type='button';b.className='avatar-choice';b.dataset.avatar=key;b.textContent=symbol;b.title=key;b.setAttribute('aria-label',key+' avatar');b.onclick=()=>{avatarRequest++;chooseAvatar(key);};avatarChoices.append(b);});
function loadAvatar(value){savedAvatar=validAvatar(value);if(!avatarDirty&&!avatarBusy)pendingAvatar=savedAvatar;updateAvatarEditor();}
function resetAvatar(){avatarGeneration++;avatarRequest++;avatarDirty=false;avatarBusy=false;savedAvatar=pendingAvatar='initials';avatarFile.value='';avatarStatus.textContent='';updateAvatarEditor();}
avatarFile.onchange=async()=>{
 const user=currentUser,request=++avatarRequest,file=avatarFile.files?.[0];avatarFile.value='';if(!file||!user)return;
 if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)){avatarStatus.textContent='Choose a PNG, JPEG, WebP or GIF smaller than 8 MB.';return;}
 let url;
 try{
  url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();
  if(currentUser?.uid!==user.uid||request!==avatarRequest)return;
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;const ctx=canvas.getContext('2d');const size=Math.min(img.naturalWidth,img.naturalHeight);if(!size||!ctx)throw Error();
  ctx.fillStyle='#151515';ctx.fillRect(0,0,96,96);ctx.drawImage(img,(img.naturalWidth-size)/2,(img.naturalHeight-size)/2,size,size,0,0,96,96);
  const value=canvas.toDataURL('image/jpeg',.78);if(validAvatar(value)!==value)throw Error();chooseAvatar(value);
 }catch(e){if(request===avatarRequest)avatarStatus.textContent='Could not read this image. Try a different file.';}finally{if(url)URL.revokeObjectURL(url);}
};
avatarSave.onclick=async()=>{
 if(!currentUser||!db||!avatarDirty||avatarBusy)return;
 const uid=currentUser.uid,generation=avatarGeneration,value=pendingAvatar;avatarBusy=true;avatarStatus.textContent='Saving…';updateAvatarEditor();
 try{await updateDoc(doc(db,'users',uid),{avatar:value});if(avatarGeneration!==generation)return;savedAvatar=value;avatarDirty=pendingAvatar!==savedAvatar;avatarStatus.textContent='Avatar saved. New chat messages will use it.';}
 catch(e){if(avatarGeneration===generation)avatarStatus.textContent='Could not save avatar. '+readableChatError(e);}
 finally{if(avatarGeneration===generation){avatarBusy=false;updateAvatarEditor();}}
};
updateAvatarEditor();

function chatNotice(message){chatStatus.textContent=message;}
function readableChatError(err){const code=err?.code||'';if(code==='permission-denied')return 'Firebase blocked chat access. Open Firestore → Rules, add the messages rules, then Publish.';if(code==='unavailable')return 'Chat cannot reach Firebase. Check your internet connection and try again.';if(code==='failed-precondition')return 'Chat query needs a Firestore index. Check the Firebase error details.';return (err?.message||'Unknown error')+' ('+(code||'no error code')+')';}
const rooms={general:{title:'general',description:'The main community conversation.'},questions:{title:'questions',description:'Ask questions and help other members.'},offtopic:{title:'off-topic',description:'Chat about anything else.'}};
let activeRoom='general',recentMessages=[],chatLoading=false,chatError='',sending=false,conversationGeneration=0;
const drafts={general:'',questions:'',offtopic:''};
const tabs=[...document.querySelectorAll('#chat [data-room]')];
const liveLabel=document.getElementById('chat-live-label'),counter=document.getElementById('chat-counter');
const roomPanel=document.getElementById('chat-room-panel'),roomTitle=document.getElementById('room-title'),roomDescription=document.getElementById('room-description');
const dmArea=document.getElementById('dm-area'),dmEnable=document.getElementById('dm-enable'),dmFind=document.getElementById('dm-find'),dmNameInput=document.getElementById('dm-username'),dmStart=document.getElementById('dm-start'),dmList=document.getElementById('dm-list'),dmStatus=document.getElementById('dm-status'),dmBlockButton=document.getElementById('dm-block');
const coinNote=document.querySelector('#chat .chat-coin-note');
let activeThread=null,dmMessages=[],dmLoading=false,dmError='',dmGeneration=0,dmViewGeneration=0,dmReady=false,dmEnabled=false,dmBusy=false,dmFindBusy=false,dmBlockBusy=false;
let dmThreads=[],dmBlocked=new Set(),dmSubscriptions=[],dmMessageUnsubscribe=null;
const dmDrafts=Object.create(null);
if(matchMedia('(max-width:740px)').matches)dmArea.open=false;
const publicName=user=>String(user?.email||'').split('@')[0].toLowerCase();
const validName=name=>/^[a-z0-9_]{3,18}$/.test(name);
const threadPartner=thread=>{const i=thread.participants.indexOf(currentUser?.uid);return i===0?{uid:thread.participants[1],name:thread.names[1]}:{uid:thread.participants[0],name:thread.names[0]};};
const makeThread=(a,b)=>{const pair=[a,b].sort((x,y)=>x.uid<y.uid?-1:x.uid>y.uid?1:0);return {id:pair.map(x=>x.uid).join(':'),participants:pair.map(x=>x.uid),names:pair.map(x=>x.name)};};
function setLive(label,connected=false){liveLabel.textContent=label;liveLabel.classList.toggle('connected',connected);}
function dmNotice(text){dmStatus.textContent=text;}
function dmAllowedToSend(){return !!currentUser&&!!activeThread&&dmReady&&dmEnabled&&!dmError&&!dmLoading&&!dmBlocked.has(threadPartner(activeThread).uid);}
function updateComposer(){
 counter.textContent=chatInput.value.length+'/500';
 chatInput.disabled=activeThread?!dmAllowedToSend():!currentUser||!!chatError;
 chatSend.disabled=chatInput.disabled||sending||!chatInput.value.trim();
}
function emptyChat(title,detail,signin=false){
 const box=document.createElement('div');box.className='chat-empty';
 const icon=document.createElement('span');icon.className='empty-icon';icon.textContent=activeThread?'@':activeRoom==='questions'?'?':'#';
 const head=document.createElement('strong');head.textContent=title;
 const message=document.createElement('span');message.textContent=detail;box.append(icon,head,message);
 if(signin){const b=document.createElement('button');b.type='button';b.className='chat-signin';b.textContent='Sign in ↗';b.onclick=()=>showPage('account');box.append(b);}
 chatMessages.replaceChildren(box);
}
function messageDeleteControls(id,threadId){
 const actions=document.createElement('div');actions.className='message-actions';
 const del=document.createElement('button');del.type='button';del.className='message-delete';del.textContent='Delete';del.setAttribute('aria-label','Delete your message');
 const cancel=document.createElement('button');cancel.type='button';cancel.className='message-cancel';cancel.textContent='Cancel';cancel.hidden=true;
 let confirming=false;
 const clear=()=>{confirming=false;del.textContent='Delete';del.setAttribute('aria-label','Delete your message');cancel.hidden=true;del.disabled=false;};
 cancel.onclick=clear;
 del.onclick=async()=>{
  if(!currentUser||!db)return;
  if(!confirming){confirming=true;del.textContent='Confirm delete';del.setAttribute('aria-label','Confirm permanent deletion');cancel.hidden=false;return;}
  const uid=currentUser.uid,generation=conversationGeneration,dmView=dmViewGeneration;del.disabled=true;cancel.disabled=true;
  try{
   await deleteDoc(threadId?doc(db,'dmThreads',threadId,'messages',id):doc(db,'messages',id));
   if(currentUser?.uid===uid&&generation===conversationGeneration&&(!threadId?!activeThread:activeThread?.id===threadId&&dmView===dmViewGeneration))chatNotice('Message deleted.');
  }catch(err){
   if(currentUser?.uid===uid&&generation===conversationGeneration)chatNotice('Could not delete message: '+(err?.code==='permission-denied'?'You can only delete your own messages. Check the updated Firestore rules.':readableChatError(err)));
   cancel.disabled=false;clear();
  }
 };
 actions.append(del,cancel);return actions;
}
function renderChatMessage(data,id,threadId=null){
 const mine=!!currentUser&&data.uid===currentUser.uid;
 const wrap=document.createElement('article');wrap.className='chat-message'+(mine?' mine':'');
 const avatar=document.createElement('span');avatar.className='chat-avatar';avatar.setAttribute('aria-hidden','true');paintAvatar(avatar,data.avatar,data.username);applyDecoration(avatar,data.decoration);
 const content=document.createElement('div');content.className='message-content';const meta=document.createElement('div');meta.className='chat-meta';
 const label=data.username||'Member';
 if(!mine&&!threadId&&currentUser&&validName(String(label).toLowerCase())){
  const name=document.createElement('button');name.type='button';name.className='chat-user-name';name.textContent=label;name.title='Start a direct message';name.setAttribute('aria-label','Message '+label);
  name.onclick=()=>{dmArea.open=true;dmNameInput.value=String(label).toLowerCase();openDMByName();};meta.append(name);
 }else{const name=document.createElement('strong');name.textContent=label;meta.append(name);}
 // Existing display-only roles and cosmetics are not access permissions.
 if(['qrz','smp'].includes(String(label).trim().toLowerCase())){const badge=document.createElement('span');badge.className='owner-badge';badge.textContent='OWNER';meta.append(badge);}
 if(String(label).trim().toLowerCase()==='qrz'){const badge=document.createElement('span');badge.className='dev-badge';badge.textContent='DEV';meta.append(badge);}
 const purchasedTag=makeTag(data.tag);if(purchasedTag)meta.append(purchasedTag);
 const time=document.createElement('time');const date=data.createdAt?.toDate?.();time.textContent=date?date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Just now';if(date){time.dateTime=date.toISOString();time.title=date.toLocaleString();}meta.append(time);
 if(mine)meta.append(messageDeleteControls(id,threadId));
 const body=document.createElement('p');body.textContent=data.text||'';content.append(meta,body);wrap.append(avatar,content);wrap.dataset.id=id;return wrap;
}
function renderRoom(forceScroll=false){
 updateComposer();
 if(!currentUser){setLive('Signed out');emptyChat('Welcome to #'+rooms[activeRoom].title,'Sign in to view and send messages.',true);return;}
 const direct=!!activeThread,error=direct?dmError:chatError,loading=direct?dmLoading:chatLoading;
 if(error){setLive('Unavailable');emptyChat('Could not load messages',error);return;}
 if(loading){setLive('Connecting…');emptyChat('Loading messages','Connecting to chat.');return;}
 setLive(direct?(dmAllowedToSend()?'Direct message':'Read only'):'Live',true);
 const atBottom=chatMessages.scrollHeight-chatMessages.scrollTop-chatMessages.clientHeight<160;
 const messages=direct?dmMessages:recentMessages.filter(m=>(m.data.room||'general')===activeRoom);
 if(!messages.length)emptyChat(direct?'Start a private conversation':'Start the conversation',direct?'Only you and @'+threadPartner(activeThread).name+' can read this conversation through the site.':'Send the first message in #'+rooms[activeRoom].title+'.');
 else{chatMessages.replaceChildren(...messages.map(m=>renderChatMessage(m.data,m.id,direct?activeThread.id:null)));if(atBottom||forceScroll)chatMessages.scrollTop=chatMessages.scrollHeight;}
}
function saveCurrentDraft(){
 if(activeThread)dmDrafts[activeThread.id]=chatInput.value;
 else drafts[activeRoom]=chatInput.value;
}
function stopThreadWatch(){dmViewGeneration++;if(dmMessageUnsubscribe)dmMessageUnsubscribe();dmMessageUnsubscribe=null;dmMessages=[];dmLoading=false;dmError='';}
function selectRoom(room){
 if(!rooms[room])return;saveCurrentDraft();stopThreadWatch();activeThread=null;activeRoom=room;chatInput.value=drafts[room];
 const info=rooms[room];roomTitle.textContent='# '+info.title;roomDescription.textContent=info.description;roomPanel.setAttribute('role','tabpanel');roomPanel.setAttribute('aria-labelledby','tab-'+room);chatInput.placeholder='Message #'+info.title;
 coinNote.hidden=false;dmBlockButton.hidden=true;
 tabs.forEach(t=>{const selected=t.dataset.room===room;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1;});
 renderDMList();renderRoom(true);if(!chatError)chatNotice(currentUser?'Be respectful and keep personal details private.':'Sign in to join the conversation.');
}
tabs.forEach((tab,i)=>{tab.onclick=()=>selectRoom(tab.dataset.room);tab.onkeydown=e=>{let next=e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;if(next<0)return;e.preventDefault();selectRoom(tabs[next].dataset.room);tabs[next].focus();};});
chatInput.addEventListener('input',updateComposer);
function startChat(){
 if(!db||!currentUser)return;if(chatUnsubscribe)chatUnsubscribe();const generation=++conversationGeneration;chatError='';chatLoading=true;recentMessages=[];if(!activeThread){renderRoom();chatNotice('Connecting to chat…');}
 chatUnsubscribe=onSnapshot(query(collection(db,'messages'),orderBy('createdAt','desc'),limit(300)),snap=>{if(generation!==conversationGeneration)return;recentMessages=[...snap.docs].reverse().map(d=>({id:d.id,data:d.data()}));chatLoading=false;chatError='';if(!activeThread)renderRoom();},err=>{if(generation!==conversationGeneration)return;chatLoading=false;chatError=readableChatError(err);if(!activeThread){renderRoom();chatNotice('Chat error: '+chatError);}});
}
function resetChat(){
 conversationGeneration++;if(chatUnsubscribe)chatUnsubscribe();chatUnsubscribe=null;recentMessages=[];chatLoading=false;chatError='';sending=false;Object.keys(drafts).forEach(k=>drafts[k]='');chatInput.value='';selectRoom('general');
}
function renderDMList(){
 dmEnable.checked=dmEnabled;dmEnable.disabled=!currentUser||!dmReady||dmBusy;
 dmNameInput.disabled=!currentUser||!dmReady||!dmEnabled||dmFindBusy;
 dmStart.disabled=dmNameInput.disabled;
 dmList.replaceChildren();
 if(currentUser&&dmThreads.length){
  for(const thread of dmThreads){
   const partner=threadPartner(thread),b=document.createElement('button');b.type='button';b.className='dm-thread';b.dataset.thread=thread.id;
   if(activeThread?.id===thread.id)b.setAttribute('aria-current','true');
   const icon=document.createElement('span');icon.className='dm-thread-avatar';icon.textContent=partner.name.slice(0,2).toUpperCase();icon.setAttribute('aria-hidden','true');
   const label=document.createElement('span');label.className='dm-thread-name';label.textContent='@'+partner.name; b.append(icon,label);
   if(dmBlocked.has(partner.uid)){const blocked=document.createElement('small');blocked.textContent='Blocked';b.append(blocked);}
   b.onclick=()=>selectDM(thread);dmList.append(b);
  }
 }
 if(activeThread){const blocked=dmBlocked.has(threadPartner(activeThread).uid);dmBlockButton.textContent=blocked?'Unblock':'Block';dmBlockButton.disabled=dmBlockBusy;}
}
function resetDM(){
 dmGeneration++;stopThreadWatch();for(const unsubscribe of dmSubscriptions)unsubscribe();dmSubscriptions=[];
 activeThread=null;dmThreads=[];dmBlocked=new Set();dmReady=false;dmEnabled=false;dmBusy=false;dmFindBusy=false;dmBlockBusy=false;Object.keys(dmDrafts).forEach(k=>delete dmDrafts[k]);
 dmNameInput.value='';dmBlockButton.hidden=true;coinNote.hidden=false;renderDMList();dmNotice(currentUser?'Loading private messages…':'Sign in to use direct messages.');
}
function startDM(){
 if(!currentUser||!db)return;
 const uid=currentUser.uid,name=publicName(currentUser),generation=dmGeneration;
 if(!validName(name)){dmNotice('Direct messages require a valid html.new username.');return;}
 const valid=()=>generation===dmGeneration&&currentUser?.uid===uid;
 dmSubscriptions.push(onSnapshot(doc(db,'dmMembers',name),snap=>{
  if(!valid())return;dmReady=true;dmEnabled=snap.exists()&&snap.data().enabled===true;renderDMList();
  dmNotice(dmEnabled?'Find someone by their exact username.':'Enable direct messages to chat privately.');
  if(activeThread)renderRoom();
 },()=>{if(!valid())return;dmReady=false;dmEnabled=false;renderDMList();dmNotice('Direct messages unavailable. Publish the new Firestore rules.');if(activeThread)renderRoom();}));
 dmSubscriptions.push(onSnapshot(query(collection(db,'dmThreads'),where('participants','array-contains',uid)),snap=>{
  if(!valid())return;dmThreads=snap.docs.map(d=>({id:d.id,...d.data()})).filter(t=>Array.isArray(t.participants)&&t.participants.length===2&&Array.isArray(t.names)&&t.names.length===2&&t.participants.includes(uid)).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));renderDMList();
 },()=>{if(!valid())return;dmNotice('Unable to load conversations. Check the Firestore rules.');}));
 dmSubscriptions.push(onSnapshot(collection(db,'dmBlocks',uid,'members'),snap=>{
  if(!valid())return;dmBlocked=new Set(snap.docs.map(d=>d.id));renderDMList();if(activeThread)renderRoom();
 },()=>{if(valid())dmNotice('Could not load your blocked users.');}));
}
dmEnable.addEventListener('change',async()=>{
 if(!currentUser||!dmReady||dmBusy)return;
 const uid=currentUser.uid,name=publicName(currentUser),generation=dmGeneration,desired=dmEnable.checked;
 dmBusy=true;renderDMList();
 try{await setDoc(doc(db,'dmMembers',name),{uid,name,enabled:desired});if(generation===dmGeneration){dmEnabled=desired;dmNotice(desired?'Direct messages enabled.':'Direct messages paused. Your history stays available.');}}
 catch(err){if(generation===dmGeneration)dmNotice('Could not update direct messages. Check the Firestore rules.');}
 finally{if(generation===dmGeneration){dmBusy=false;renderDMList();if(activeThread)renderRoom();}}
});
async function openDMByName(){
 if(!currentUser){dmNotice('Sign in first.');return;}
 if(!dmReady||!dmEnabled){dmNotice('Enable direct messages first.');dmEnable.focus();return;}
 if(dmFindBusy)return;
 const name=dmNameInput.value.trim().replace(/^@/,'').toLowerCase(),me=publicName(currentUser),uid=currentUser.uid,generation=dmGeneration;
 if(!validName(name)){dmNotice('Enter an exact username (3–18 letters, numbers or underscores).');return;}
 if(name===me){dmNotice('Choose another user.');return;}
 dmFindBusy=true;renderDMList();dmNotice('Looking up @'+name+'…');
 try{
  const existing=dmThreads.find(thread=>threadPartner(thread).name===name);
  if(existing){if(generation===dmGeneration){selectDM(existing);dmNameInput.value='';dmNotice('Conversation opened.');}return;}
  const member=await getDoc(doc(db,'dmMembers',name));
  if(generation!==dmGeneration)return;
  if(!member.exists()||member.data().enabled!==true||member.data().name!==name)throw Error('Member not available');
  const other=member.data().uid;
  if(typeof other!=='string'||other===uid||dmBlocked.has(other))throw Error('Member not available');
  const thread=makeThread({uid,name:me},{uid:other,name});
  const ref=doc(db,'dmThreads',thread.id);
  // A deterministic pair ID prevents duplicate threads. If an existing thread
  // appeared concurrently, reuse it rather than modifying its participant list.
  let read=null;try{read=await getDoc(ref);}catch(_){}
  if(generation!==dmGeneration)return;
  if(!read?.exists()){
   try{await setDoc(ref,{participants:thread.participants,names:thread.names,createdAt:serverTimestamp()});}
   catch(err){const retry=await getDoc(ref);if(!retry.exists())throw err;read=retry;}
  }
  if(generation!==dmGeneration)return;
  const opened=read?.exists()?{id:read.id,...read.data()}:thread;
  if(!dmThreads.some(t=>t.id===opened.id))dmThreads.unshift(opened);
  selectDM(opened);dmNameInput.value='';dmNotice('Conversation opened.');
 }catch(err){if(generation===dmGeneration)dmNotice('That user is unavailable for direct messages. Check the username and ask them to enable DMs.');}
 finally{if(generation===dmGeneration){dmFindBusy=false;renderDMList();}}
}
dmFind.addEventListener('submit',e=>{e.preventDefault();openDMByName();});
function selectDM(thread){
 if(!currentUser||!thread.participants.includes(currentUser.uid))return;
 saveCurrentDraft();stopThreadWatch();activeThread=thread;dmLoading=true;const partner=threadPartner(thread),view=dmViewGeneration,generation=dmGeneration;
 roomTitle.textContent='@'+partner.name;roomDescription.textContent='One-to-one conversation';roomPanel.setAttribute('role','region');roomPanel.setAttribute('aria-labelledby','room-title');
 chatInput.value=dmDrafts[thread.id]||'';chatInput.placeholder='Message @'+partner.name;
 tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected','false');tab.tabIndex=i===0?0:-1;});
 coinNote.hidden=true;dmBlockButton.hidden=false;
 if(matchMedia('(max-width:740px)').matches)dmArea.open=false;
 renderDMList();renderRoom(true);
 chatNotice(dmBlocked.has(partner.uid)?'You blocked this user. Unblock to message.':dmEnabled?'Private messages do not earn coins. Keep personal details private.':'Enable direct messages to send messages.');
 dmMessageUnsubscribe=onSnapshot(query(collection(db,'dmThreads',thread.id,'messages'),orderBy('createdAt','desc'),limit(200)),snap=>{
  if(view!==dmViewGeneration||generation!==dmGeneration)return;dmMessages=[...snap.docs].reverse().map(d=>({id:d.id,data:d.data()}));dmLoading=false;dmError='';renderRoom();
 },err=>{if(view!==dmViewGeneration||generation!==dmGeneration)return;dmLoading=false;dmError='Unable to read this conversation. Check your Firebase rules.';renderRoom();chatNotice(dmError);});
}
dmBlockButton.addEventListener('click',async()=>{
 if(!currentUser||!activeThread||dmBlockBusy)return;
 const uid=currentUser.uid,partner=threadPartner(activeThread),blocked=dmBlocked.has(partner.uid),generation=dmGeneration,threadId=activeThread.id;
 dmBlockBusy=true;renderDMList();
 try{
  const ref=doc(db,'dmBlocks',uid,'members',partner.uid);
  if(blocked)await deleteDoc(ref);else await setDoc(ref,{blocked:true});
  if(generation===dmGeneration){if(blocked)dmBlocked.delete(partner.uid);else dmBlocked.add(partner.uid);if(activeThread?.id===threadId)chatNotice(blocked?'User unblocked.':'User blocked. They can no longer send you direct messages.');}
 }catch(err){if(generation===dmGeneration)chatNotice('Could not update the block setting. Check the Firebase rules.');}
 finally{if(generation===dmGeneration){dmBlockBusy=false;renderDMList();if(activeThread)renderRoom();}}
});
async function sendDirectMessage(text){
 if(!dmAllowedToSend()||sending)return;
 const thread=activeThread,uid=currentUser.uid,name=publicName(currentUser),generation=dmGeneration;
 dmDrafts[thread.id]=text;sending=true;updateComposer();
 try{
  await addDoc(collection(db,'dmThreads',thread.id,'messages'),{uid,username:name,text,createdAt:serverTimestamp()});
  if(generation!==dmGeneration)return;
  if(activeThread?.id===thread.id&&chatInput.value.trim().replace(/\s+/g,' ')===text){chatInput.value='';dmDrafts[thread.id]='';}
  else if(activeThread?.id!==thread.id&&dmDrafts[thread.id]===text)dmDrafts[thread.id]='';
  if(activeThread?.id===thread.id)chatNotice('Message sent.');
 }catch(err){if(generation===dmGeneration&&activeThread?.id===thread.id)chatNotice(err?.code==='permission-denied'?'Message not sent. The recipient may have disabled DMs or blocked you.':'Message not sent: '+readableChatError(err));}
 finally{if(generation===dmGeneration){sending=false;updateComposer();if(activeThread?.id===thread.id)chatInput.focus();}}
}
renderDMList();

const rewardAmounts=[10,50,75,100,125,175,300];
const shopItems=[
 {"id":"archive","type":"tag","name":"ARCHIVE","price":100,"desc":"Minimal silver label"},
 {"id":"afterhours","type":"tag","name":"AFTER HOURS","price":100,"desc":"Muted violet label"},
 {"id":"velocity","type":"tag","name":"VELOCITY","price":100,"desc":"Ice mint label"},
 {"id":"chrome","type":"tag","name":"CHROME","price":100,"desc":"Polished steel label"},
 {"id":"noir","type":"tag","name":"NOIR","price":100,"desc":"Monochrome label"},
 {"id":"rare","type":"tag","name":"RARE","price":100,"desc":"Warm gold label"},
 {"id":"silver","type":"decoration","name":"Silver frame","price":100,"desc":"Clean silver outline"},
 {"id":"obsidian","type":"decoration","name":"Obsidian frame","price":100,"desc":"Matte graphite edge"},
 {"id":"orbit","type":"decoration","name":"Orbit","price":100,"desc":"Animated blue halo"},
 {"id":"aurora","type":"decoration","name":"Aurora","price":100,"desc":"Animated mint and violet glow"},
 {"id":"eclipse","type":"decoration","name":"Eclipse","price":100,"desc":"Animated amber warmth"},
 {"id":"plasma","type":"decoration","name":"Plasma","price":100,"desc":"Animated violet light"},
 {"id":"star","type":"tag","name":"STAR","price":100,"desc":"Bright aqua lettering"},
 {"id":"cool","type":"tag","name":"COOL","price":100,"desc":"Icy blue lettering"},
 {"id":"special","type":"tag","name":"SPECIAL","price":100,"desc":"Soft lilac lettering"},
 {"id":"tuff","type":"tag","name":"TUFF","price":100,"desc":"Bold coral lettering"},
 {"id":"yummy","type":"tag","name":"YUMMY","price":100,"desc":"Rose candy lettering"},
 {"id":"femboy","type":"tag","name":"FEMBOY","price":100,"desc":"Pink identity label"},
 {"id":"tomboy","type":"tag","name":"TOMBOY","price":100,"desc":"Deep teal identity label"},
 {"id":"aura","type":"tag","name":"AURA","price":100,"desc":"Violet gradient lettering"},
 {"id":"larp","type":"tag","name":"LARP","price":100,"desc":"Fresh lime lettering"},
 {"id":"polar_glow","type":"decoration","name":"Polar Glow","price":100,"desc":"A shifting ring of turquoise and purple"},
 {"id":"starstream","type":"decoration","name":"Starstream","price":100,"desc":"Sparkling trails framing your avatar"},
 {"id":"snow_fox","type":"decoration","name":"Snow Fox","price":100,"desc":"A frosty frame with little geometric ears"},
 {"id":"comet_trail","type":"decoration","name":"Comet Trail","price":100,"desc":"A tiny star sweeping across a night sky"},
 {"id":"frost_globe","type":"decoration","name":"Frost Globe","price":100,"desc":"Ice-blue glass rim with drifting frost"},
 {"id":"festive_lights","type":"decoration","name":"Festive Lights","price":100,"desc":"Colourful lights along your avatar edge"},
 {"id":"holly_halo","type":"decoration","name":"Holly Halo","price":100,"desc":"Evergreen trim with berry accents"},
 {"id":"snow_cat","type":"decoration","name":"Snow Cat","price":100,"desc":"A playful snowy cat-ear frame"},
 {"id":"polar_skyline","type":"effect","name":"Polar Skyline","price":100,"desc":"A northern-sky glow across your profile card"}
];
const itemById=id=>shopItems.find(item=>item.id===id);
const blankWallet=()=>({balance:0,streak:0,lastLogin:null,chatDate:null,chatEarned:0,lastMessage:'',owned:[],tag:'',decoration:'',lastPurchase:''});
const utcDay=stamp=>stamp?.toDate?Math.floor(stamp.toDate().getTime()/86400000):null;
const todayUTC=()=>Math.floor(Date.now()/86400000);
const claimDay=(wallet,today)=>utcDay(wallet.lastLogin)===today?0:utcDay(wallet.lastLogin)===today-1&&wallet.streak<7?wallet.streak+1:1;
const countWords=text=>text.trim().split(/ +/).filter(Boolean).length;
const chatEarnPlan=(wallet,text,today)=>{const prior=utcDay(wallet.chatDate)===today?wallet.chatEarned:0;return {award:Math.min(250-prior,countWords(text)),prior};};
const E=id=>document.getElementById(id);
let wallet=null,walletUnsubscribe=null,economyGeneration=0,shopFilter='all',economyBusy=false,claimBusy=false,lastSeenUTC=todayUTC(),economyError='';
function applyDecoration(node,id){for(const cls of [...node.classList])if(cls==='avatar-decoration'||cls.startsWith('deco-'))node.classList.remove(cls);if(itemById(id)?.type==='decoration')node.classList.add('avatar-decoration','deco-'+id);}
function applyProfileEffect(node,id){
 for(const cls of [...node.classList])if(cls.startsWith('profile-effect-'))node.classList.remove(cls);
 if(itemById(id)?.type==='effect')node.classList.add('profile-effect-'+id);
}
function makeTag(id){const item=itemById(id);if(item?.type!=='tag')return null;const tag=document.createElement('span');tag.className='cosmetic-tag tag-'+id;tag.textContent=item.name;return tag;}
function shopNotice(text){E('shop-status').textContent=text;}
function renderShop(){
 const active=!!currentUser&&!!wallet,today=todayUTC(),w=wallet||blankWallet(),next=claimDay(w,today),claimedToday=utcDay(w.lastLogin)===today;
 const shownStreak=claimedToday?w.streak:next>1?next-1:0;const earned=utcDay(w.chatDate)===today?w.chatEarned:0;
 E('shop-balance').textContent=active?w.balance.toLocaleString():'—';E('profile-coins').textContent=active?w.balance.toLocaleString():'—';
 E('streak-label').textContent=shownStreak+' / 7 days';E('reward-caption').textContent=!active?'Sign in to start your streak.':claimedToday?'Reward claimed. Come back tomorrow!':'Day '+next+' reward is available.';
 const dayNodes=rewardAmounts.map((amount,i)=>{const day=i+1,node=document.createElement('div');node.className='reward-day'+(day===7?' final':'')+(day<=shownStreak?' claimed':'')+(active&&day===next?' next':'');const label=document.createElement('span');label.textContent='Day '+day;const coin=document.createElement('span');coin.className='coin-symbol';coin.textContent=day<=shownStreak?'✓':'◉';const value=document.createElement('strong');value.textContent=amount;node.append(label,coin,value);return node;});E('reward-days').replaceChildren(...dayNodes);
 E('claim-reward').disabled=!active||!next||claimBusy;E('claim-reward').textContent=claimedToday?'Claimed today':claimBusy?'Claiming…':'Claim reward';
 E('chat-earned').textContent=earned+' / 250';E('chat-earn-progress').value=earned;E('chat-coin-count').textContent=active?earned+' / 250 chat coins today':'Sign in to earn chat coins';
 applyProfileEffect(profileCard,w.effect);applyDecoration(E('profile-avatar'),w.decoration);const activeTag=makeTag(w.tag);E('profile-tag').replaceChildren(...(activeTag?[activeTag]:[]));
 const grid=E('shop-grid');grid.replaceChildren();for(const item of shopItems){
 const isOwned=w.owned.includes(item.id),equipped=w[item.type]===item.id;
 if(shopFilter==='owned'&&!isOwned||shopFilter!=='all'&&shopFilter!=='owned'&&shopFilter!==item.type)continue;
 const card=document.createElement('article');card.className='shop-card';const preview=document.createElement('div');preview.className='shop-preview';
 if(item.type==='tag')preview.append(makeTag(item.id));
 else if(item.type==='effect'){
  const profile=document.createElement('div');profile.className='effect-preview';applyProfileEffect(profile,item.id);
  const avatar=document.createElement('span');avatar.className='effect-preview-avatar';avatar.textContent='H';
  const sample=document.createElement('strong');sample.textContent='You';profile.append(avatar,sample);preview.append(profile);
 }else{const avatar=document.createElement('span');avatar.className='preview-avatar';avatar.textContent='H';applyDecoration(avatar,item.id);preview.append(avatar);}
 const name=document.createElement('h3');name.textContent=item.name;const desc=document.createElement('p');desc.textContent=item.desc;
 const foot=document.createElement('div');foot.className='shop-card-foot';const price=document.createElement('span');price.className='shop-price';price.textContent=isOwned?'Owned':'◉ '+item.price;
 const b=document.createElement('button');b.type='button';b.className='primary';b.textContent=equipped?'Unequip':isOwned?'Equip':'Buy';b.disabled=!active||economyBusy||(!isOwned&&w.balance<item.price);b.onclick=()=>shopAction(item);foot.append(price,b);card.append(preview,name,desc,foot);grid.append(card);
 }
 if(!grid.children.length){const p=document.createElement('p');p.className='chat-footnote';p.textContent='Your purchased cosmetics will appear here.';grid.append(p);}
}
function walletRef(uid){return doc(db,'wallets',uid);}
async function ensureWallet(uid){await runTransaction(db,async tx=>{const ref=walletRef(uid),snap=await tx.get(ref);if(!snap.exists())tx.set(ref,blankWallet());});}
async function claimReward(){
 if(!currentUser||!wallet||claimBusy)return;const uid=currentUser.uid,generation=economyGeneration;claimBusy=true;renderShop();
 try{const amount=await runTransaction(db,async tx=>{const ref=walletRef(uid),snap=await tx.get(ref);if(!snap.exists())throw Error('Wallet unavailable');const w=snap.data(),day=claimDay(w,todayUTC());if(!day)return 0;const amount=rewardAmounts[day-1];tx.update(ref,{balance:w.balance+amount,streak:day,lastLogin:serverTimestamp()});return amount;});if(generation===economyGeneration&&amount)shopNotice('Daily reward claimed! +'+amount+' coins');}
 catch(err){if(generation===economyGeneration)shopNotice('Reward could not be claimed. '+readableChatError(err));}
 finally{if(generation===economyGeneration){claimBusy=false;renderShop();}}
}
async function shopAction(item){
 if(!currentUser||!wallet||economyBusy)return;const uid=currentUser.uid,generation=economyGeneration;economyBusy=true;renderShop();
 try{const result=await runTransaction(db,async tx=>{const ref=walletRef(uid),snap=await tx.get(ref);if(!snap.exists())throw Error('Wallet unavailable');const w=snap.data();if(w.owned.includes(item.id)){const next=w[item.type]===item.id?'':item.id;tx.update(ref,{[item.type]:next});return next?'Equipped '+item.name:'Unequipped '+item.name;}if(w.balance<item.price)throw Error('Not enough coins');tx.update(ref,{balance:w.balance-item.price,owned:[...w.owned,item.id],lastPurchase:item.id});return 'Purchased '+item.name+'! Equip it anytime.';});if(generation===economyGeneration)shopNotice(result);}
 catch(err){if(generation===economyGeneration)shopNotice('Could not complete purchase. '+readableChatError(err));}
 finally{if(generation===economyGeneration){economyBusy=false;renderShop();}}
}
function stopEconomy(){economyGeneration++;if(walletUnsubscribe)walletUnsubscribe();walletUnsubscribe=null;wallet=null;economyBusy=false;claimBusy=false;economyError='';shopNotice('Sign in to earn and spend coins.');renderShop();}

async function creditOwnerBonus(uid){
 const email=String(currentUser?.email||'').toLowerCase();
 if(!['qrz@accounts.htmlnew.app','smp@accounts.htmlnew.app'].includes(email))return false;
 return runTransaction(db,async tx=>{
  const ref=walletRef(uid),snap=await tx.get(ref);
  if(!snap.exists())return false;
  const w=snap.data();if(w.ownerBonus===true)return false;
  tx.update(ref,{balance:w.balance+1000,ownerBonus:true});
  return true;
 });
}

async function startEconomy(){
 if(!currentUser||!db)return;const uid=currentUser.uid,generation=economyGeneration;
 shopNotice('Loading your coins…');
 try{await ensureWallet(uid);if(generation!==economyGeneration)return;let bonus=false;try{bonus=await creditOwnerBonus(uid);}catch(err){console.warn('Owner bonus requires updated Firestore rules.',err);}if(generation!==economyGeneration)return;let first=true;walletUnsubscribe=onSnapshot(walletRef(uid),snap=>{if(generation!==economyGeneration)return;wallet=snap.exists()?snap.data():null;economyError='';renderShop();if(first){first=false;shopNotice(bonus?'Owner bonus claimed! +1,000 coins':'Your coins and cosmetics sync with your account.');claimReward();}},err=>{if(generation!==economyGeneration)return;economyError='The new wallet rules are required.';shopNotice(economyError+' '+readableChatError(err));wallet=null;renderShop();});}
 catch(err){if(generation===economyGeneration){economyError='Publish the included Firestore rules to activate coins and the shop.';shopNotice(economyError);renderShop();}}
}
async function sendWithCoins(room,uid,text){
 const msg=doc(collection(db,'messages')),ref=walletRef(uid);
 return runTransaction(db,async tx=>{
  const snap=await tx.get(ref);if(!snap.exists())throw Error('Wallet is not ready. Open Shop and check your connection.');const w=snap.data(),{award,prior}=chatEarnPlan(w,text,todayUTC());
  tx.set(msg,{uid,username:chatUsername,avatar:savedAvatar,text,room,tag:w.tag,decoration:w.decoration,createdAt:serverTimestamp()});
  tx.update(ref,{balance:w.balance+award,chatDate:serverTimestamp(),chatEarned:prior+award,lastMessage:msg.id});
  return award;
 });
}
E('claim-reward').onclick=claimReward;
E('shop-filters').querySelectorAll('button').forEach(b=>{b.onclick=()=>{shopFilter=b.dataset.filter;E('shop-filters').querySelectorAll('button').forEach(k=>k.setAttribute('aria-pressed',String(k===b)));renderShop();};});
setInterval(()=>{const d=todayUTC();if(d!==lastSeenUTC){lastSeenUTC=d;renderShop();if(wallet)claimReward();}},30000);
renderShop();

function stopPresence(){
  if(presenceUnsubscribe){presenceUnsubscribe();presenceUnsubscribe=null;}
  if(onlineUnsubscribe){onlineUnsubscribe();onlineUnsubscribe=null;}
  if(chatOnlineCount)chatOnlineCount.textContent='Sign in to see online members';
}
function startPresence(){
  if(!rtdb||!currentUser)return;
  stopPresence();
  const myStatusRef=rtdbRef(rtdb,'status/'+currentUser.uid);
  const connectedRef=rtdbRef(rtdb,'.info/connected');
  presenceUnsubscribe=onValue(connectedRef,async snap=>{
    if(snap.val()!==true)return;
    try{
      await onDisconnect(myStatusRef).set({state:'offline',lastChanged:rtdbServerTimestamp()});
      await rtdbSet(myStatusRef,{state:'online',lastChanged:rtdbServerTimestamp()});
    }catch(err){
      chatOnlineCount.textContent='Online status unavailable';
    }
  },err=>{chatOnlineCount.textContent='Online status unavailable';});
  const allStatusRef=rtdbRef(rtdb,'status');
  onlineUnsubscribe=onValue(allStatusRef,snap=>{
    const statuses=snap.val()||{};
    const count=Object.values(statuses).filter(item=>item&&item.state==='online').length;
    if(chatOnlineCount)chatOnlineCount.textContent=count+' online';
  },err=>{if(chatOnlineCount)chatOnlineCount.textContent='Online status unavailable';console.warn('Presence listener:',err);});
}

function say(message,kind=''){status.textContent=message;status.className='auth-status '+kind;}
function setMode(next){mode=next;const registering=mode==='register';document.getElementById('auth-title').textContent=registering?'Create account':'Welcome back';document.getElementById('auth-subtitle').textContent=registering?'Join html.new and track your stats.':'Sign in to your html.new account.';usernameField.hidden=false;usernameInput.required=true;usernameInput.placeholder=registering?'Choose a username':'Your username';emailField.hidden=!registering;emailInput.required=false;submit.textContent=registering?'Create account':'Sign in';document.getElementById('auth-switch').innerHTML=registering?'Already registered? <button type="button" id="switch-auth">Sign in</button>':'New here? <button type="button" id="switch-auth">Create an account</button>';document.getElementById('switch-auth').addEventListener('click',()=>setMode(registering?'login':'register'));}
document.getElementById('switch-auth').addEventListener('click',()=>setMode('register'));
setMode('login');
function friendlyError(e){const map={'auth/email-already-in-use':'That email is already registered.','auth/invalid-email':'Enter a valid email address.','auth/weak-password':'Use a password with at least 8 characters.','auth/invalid-credential':'Username or password is incorrect.','auth/network-request-failed':'Network error. Check your connection.'};return map[e.code]||'Could not complete that action. Check your details and try again.';}
function formatTime(seconds){if(seconds<60)return seconds+' sec';const m=Math.floor(seconds/60),h=Math.floor(m/60);return h?`${h} hr ${m%60} min`:`${m} min`;}
async function updateProfile(){if(!currentUser||!db)return;const ref=doc(db,'users',currentUser.uid);const snap=await getDoc(ref);const data=snap.exists()?snap.data():{};const games=data.games||{};const top=Object.entries(games).sort((a,b)=>b[1]-a[1])[0];document.getElementById('profile-name').textContent=data.username||'Your account';chatUsername=data.username||chatUsername; if(!avatarDirty&&!avatarBusy)loadAvatar(data.avatar);document.getElementById('stat-time').textContent=formatTime(data.totalSeconds||0);document.getElementById('stat-games').textContent=Object.values(games).reduce((a,b)=>a+b,0);document.getElementById('stat-top-game').textContent=top?`${top[0]} · ${top[1]} opens`:'No games yet';}
async function addTime(seconds){if(!currentUser||!db||seconds<=0)return;try{await updateDoc(doc(db,'users',currentUser.uid),{totalSeconds:increment(seconds)});}catch(e){console.warn('Could not save time',e);}}
if(!configured){say('Account registration and sign-in need your Firebase project settings.');submit.disabled=true;}
else{try{const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);rtdb=getDatabase(app,'https://html-e02d0-default-rtdb.firebaseio.com/');onAuthStateChanged(auth,async user=>{currentUser=user;resetDM();resetChat();resetAvatar();stopEconomy();authCard.hidden=!!user;profileCard.hidden=!user;if(user){try{const userSnap=await getDoc(doc(db,'users',user.uid));if(currentUser?.uid!==user.uid)return;chatUsername=userSnap.exists()?(userSnap.data().username||user.email?.split('@')[0]||'Member'):(user.email?.split('@')[0]||'Member');loadAvatar(userSnap.exists()?userSnap.data().avatar:null);}catch(err){chatUsername=user.email?.split('@')[0]||'Member';chatNotice('Signed in, but could not read your profile: '+readableChatError(err));}if(currentUser?.uid!==user.uid)return;startChat();startDM();startPresence();startEconomy();sessionStarted=Date.now();sessionSeconds=0;await updateProfile();clearInterval(tick);tick=setInterval(async()=>{const now=Date.now();const elapsed=Math.floor((now-sessionStarted)/1000);const delta=elapsed-sessionSeconds;if(delta>=30){sessionSeconds=elapsed;await addTime(delta);await updateProfile();}},30000);}else{clearInterval(tick);stopPresence();}});submit.disabled=false;say('');}catch(e){throw e;}}
form.addEventListener('submit',async e=>{e.preventDefault();if(!configured||submit.disabled||!auth||!db)return;submit.disabled=true;try{if(mode==='register'){const username=usernameInput.value.trim();if(!/^[a-zA-Z0-9_]{3,18}$/.test(username))throw {code:'username/invalid'};const internalEmail=username.toLowerCase()+'@accounts.htmlnew.app';const cred=await createUserWithEmailAndPassword(auth,internalEmail,passwordInput.value);await setDoc(doc(db,'users',cred.user.uid),{username,contactEmail:emailInput.value.trim()||null,totalSeconds:0,games:{},createdAt:serverTimestamp()});say('Account created. Welcome to html.new!','ok');}else{const username=usernameInput.value.trim();if(!/^[a-zA-Z0-9_]{3,18}$/.test(username))throw {code:'username/invalid'};const internalEmail=username.toLowerCase()+'@accounts.htmlnew.app';await signInWithEmailAndPassword(auth,internalEmail,passwordInput.value);say('Signed in successfully.','ok');}}catch(err){say(err.code==='username/invalid'?'Username must be 3–18 letters, numbers or underscores.':friendlyError(err),'error');}finally{submit.disabled=false;}});
document.getElementById('signout-btn').addEventListener('click',async()=>{if(currentUser){await addTime(Math.floor((Date.now()-sessionStarted)/1000)-sessionSeconds);await signOut(auth);}});
// Count a game when its card is opened. A short delay batches rapid clicks.
document.addEventListener('click',async e=>{const card=e.target.closest('#games-grid a.card');if(!card||!currentUser||!db)return;const name=card.querySelector('strong')?.textContent;if(!name)return;try{await updateDoc(doc(db,'users',currentUser.uid),{['games.'+name]:increment(1)});await updateProfile();}catch(err){console.warn(err);}});
window.addEventListener('pagehide',()=>{if(currentUser&&db){const elapsed=Math.floor((Date.now()-sessionStarted)/1000)-sessionSeconds;if(elapsed>0)updateDoc(doc(db,'users',currentUser.uid),{totalSeconds:increment(elapsed)}).catch(()=>{});}});
chatForm.addEventListener('submit',async e=>{
 e.preventDefault();const text=chatInput.value.trim().replace(/\s+/g,' ');if(!text||!currentUser||!db||sending)return;
 if(activeThread){await sendDirectMessage(text);return;}
 if(chatError)return;
 const room=activeRoom,uid=currentUser.uid,generation=conversationGeneration;drafts[room]=text;sending=true;updateComposer();
 try{if(wallet){const earned=await sendWithCoins(room,uid,text);if(generation===conversationGeneration&&!activeThread&&activeRoom===room)chatNotice(earned?'+'+earned+' chat coins earned!':'Daily chat coin limit reached.');}else if(economyError){await addDoc(collection(db,'messages'),{uid,username:chatUsername,avatar:savedAvatar,text,room,createdAt:serverTimestamp()});if(generation===conversationGeneration&&!activeThread&&activeRoom===room)chatNotice('Message sent. Publish wallet rules to earn chat coins.');}else{throw Error('Coins are still loading. Please try again in a moment.');}if(generation!==conversationGeneration)return;if(!activeThread&&activeRoom===room&&chatInput.value.trim().replace(/\s+/g,' ')===text){chatInput.value='';drafts[room]='';}else if((activeThread||activeRoom!==room)&&drafts[room]===text){drafts[room]='';}}
 catch(err){if(generation===conversationGeneration&&!activeThread&&activeRoom===room)chatNotice('Message not sent: '+readableChatError(err));}
 finally{if(generation===conversationGeneration){sending=false;updateComposer();if(!activeThread&&activeRoom===room)chatInput.focus();}}
});
