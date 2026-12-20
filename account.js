import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp, increment, collection, addDoc, query, orderBy, limit, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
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
let activeChatRoom='general';
let chatRoomMessages=[];
const chatRoomInfo={
  general:{title:'general',description:'The main community conversation'},
  minecraft:{title:'minecraft',description:'Minecraft Java, Bedrock, PvP and builds'},
  smp:{title:'smp-chat',description:'Servers, survival worlds and SMP talk'},
  offtopic:{title:'off-topic',description:'Chat about anything else'}
};
function chatNotice(message){chatStatus.textContent=message;}
function readableChatError(err){const code=err?.code||'';if(code==='permission-denied')return 'Firebase blocked chat access. Check Firestore → Rules and make sure signed-in members can read and create messages.';if(code==='unavailable')return 'Chat cannot reach Firebase. Check your internet connection and try again.';if(code==='failed-precondition')return 'Chat query needs a Firestore index. Check the Firebase error details.';return (err?.message||'Unknown error')+' ('+(code||'no error code')+')';}
function renderChatMessage(data,id){
  const wrap=document.createElement('article');
  wrap.className='chat-message'+(currentUser&&data.uid===currentUser.uid?' mine':'');
  const meta=document.createElement('div');meta.className='chat-meta';
  const name=document.createElement('strong');name.className='chat-author';name.textContent=data.username||'Member';
  meta.append(name);
  // These labels are visual username badges. For tamper-proof ownership, use verified Firebase UIDs/roles.
  if(['qrz','smp'].includes(String(data.username||'').trim().toLowerCase())){
    const badge=document.createElement('span');badge.className='owner-badge';badge.textContent='OWNER';meta.append(badge);
  }
  const time=document.createElement('time');
  time.textContent=data.createdAt?.toDate?data.createdAt.toDate().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Just now';
  meta.append(time);
  const body=document.createElement('p');body.textContent=data.text||'';
  wrap.append(meta,body);wrap.dataset.id=id;return wrap;
}
function renderActiveRoom(){
  chatMessages.replaceChildren();
  const visible=chatRoomMessages.filter(item=>(item.data.room||'general')===activeChatRoom);
  if(!visible.length){
    const empty=document.createElement('div');empty.className='chat-empty';
    empty.textContent='No messages here yet. Start the conversation.';
    chatMessages.append(empty);
  }else{
    visible.forEach(item=>chatMessages.append(renderChatMessage(item.data,item.id)));
    chatMessages.scrollTop=chatMessages.scrollHeight;
  }
  const info=chatRoomInfo[activeChatRoom];
  document.getElementById('chat-room-title').textContent=info.title;
  document.getElementById('chat-room-description').textContent=info.description;
  document.getElementById('chat-welcome-room').textContent=info.title;
  chatInput.placeholder='Message #'+info.title;
  document.querySelectorAll('.chat-room').forEach(button=>button.classList.toggle('active',button.dataset.room===activeChatRoom));
}
function setChatRoom(room){
  if(!chatRoomInfo[room])return;
  activeChatRoom=room;
  renderActiveRoom();
  if(currentUser)chatNotice('Live chat · #'+chatRoomInfo[room].title+' · Be kind and keep personal details private.');
}
document.querySelectorAll('.chat-room').forEach(button=>button.addEventListener('click',()=>setChatRoom(button.dataset.room)));
function startChat(){
  if(!db||!currentUser)return;
  if(chatUnsubscribe)chatUnsubscribe();
  chatInput.disabled=false;chatSend.disabled=false;chatNotice('Loading messages…');
  chatMessages.innerHTML='<div class="chat-empty">Loading chat…</div>';
  chatUnsubscribe=onSnapshot(query(collection(db,'messages'),orderBy('createdAt','desc'),limit(120)),snap=>{
    chatRoomMessages=snap.docs.reverse().map(d=>({id:d.id,data:d.data()}));
    renderActiveRoom();
    chatNotice('Live chat · #'+chatRoomInfo[activeChatRoom].title+' · '+chatRoomMessages.filter(item=>(item.data.room||'general')===activeChatRoom).length+' messages loaded');
  },err=>{
    chatMessages.innerHTML='<div class="chat-empty">Could not load messages.</div>';
    chatNotice('Chat error: '+readableChatError(err));
  });
}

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
      chatNotice('Online status could not connect: '+(err?.message||'Check Realtime Database rules.'));
    }
  },err=>chatNotice('Online status error: '+(err?.message||'Check Realtime Database rules.')));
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
async function updateProfile(){if(!currentUser||!db)return;const ref=doc(db,'users',currentUser.uid);const snap=await getDoc(ref);const data=snap.exists()?snap.data():{};const games=data.games||{};const top=Object.entries(games).sort((a,b)=>b[1]-a[1])[0];document.getElementById('profile-name').textContent=data.username||'Your account';document.getElementById('stat-time').textContent=formatTime(data.totalSeconds||0);document.getElementById('stat-games').textContent=Object.values(games).reduce((a,b)=>a+b,0);document.getElementById('stat-top-game').textContent=top?`${top[0]} · ${top[1]} opens`:'No games yet';}
async function addTime(seconds){if(!currentUser||!db||seconds<=0)return;try{await updateDoc(doc(db,'users',currentUser.uid),{totalSeconds:increment(seconds)});}catch(e){console.warn('Could not save time',e);}}
if(!configured){say('Account registration and sign-in need your Firebase project settings.');submit.disabled=true;}
else{try{const app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);rtdb=getDatabase(app,'https://html-e02d0-default-rtdb.firebaseio.com/');onAuthStateChanged(auth,async user=>{currentUser=user;authCard.hidden=!!user;profileCard.hidden=!user;if(user){try{const userSnap=await getDoc(doc(db,'users',user.uid));chatUsername=userSnap.exists()?(userSnap.data().username||'Member'):'Member';}catch(err){chatUsername='Member';chatNotice('Signed in, but could not read your profile: '+readableChatError(err));}startChat();startPresence();sessionStarted=Date.now();sessionSeconds=0;await updateProfile();clearInterval(tick);tick=setInterval(async()=>{const now=Date.now();const elapsed=Math.floor((now-sessionStarted)/1000);const delta=elapsed-sessionSeconds;if(delta>=30){sessionSeconds=elapsed;await addTime(delta);await updateProfile();}},30000);}else{clearInterval(tick);stopPresence();if(chatUnsubscribe)chatUnsubscribe();chatUnsubscribe=null;chatInput.disabled=true;chatSend.disabled=true;chatNotice('Sign in to your account to join the conversation.');chatMessages.innerHTML='<div class="chat-empty">Sign in to view and send messages.</div>';}});}catch(e){say('Firebase setup error: '+e.message,'error');}}
form.addEventListener('submit',async e=>{e.preventDefault();if(!configured)return;submit.disabled=true;try{if(mode==='register'){const username=usernameInput.value.trim();if(!/^[a-zA-Z0-9_]{3,18}$/.test(username))throw {code:'username/invalid'};const internalEmail=username.toLowerCase()+'@accounts.htmlnew.app';const cred=await createUserWithEmailAndPassword(auth,internalEmail,passwordInput.value);await setDoc(doc(db,'users',cred.user.uid),{username,contactEmail:emailInput.value.trim()||null,totalSeconds:0,games:{},createdAt:serverTimestamp()});say('Account created. Welcome to html.new!','ok');}else{const username=usernameInput.value.trim();if(!/^[a-zA-Z0-9_]{3,18}$/.test(username))throw {code:'username/invalid'};const internalEmail=username.toLowerCase()+'@accounts.htmlnew.app';await signInWithEmailAndPassword(auth,internalEmail,passwordInput.value);say('Signed in successfully.','ok');}}catch(err){say(err.code==='username/invalid'?'Username must be 3–18 letters, numbers or underscores.':friendlyError(err),'error');}finally{submit.disabled=false;}});
document.getElementById('signout-btn').addEventListener('click',async()=>{if(currentUser){await addTime(Math.floor((Date.now()-sessionStarted)/1000)-sessionSeconds);await signOut(auth);}});
// Count a game when its card is opened. A short delay batches rapid clicks.
document.addEventListener('click',async e=>{const card=e.target.closest('#games-grid a.card');if(!card||!currentUser||!db)return;const name=card.querySelector('strong')?.textContent;if(!name)return;try{await updateDoc(doc(db,'users',currentUser.uid),{['games.'+name]:increment(1)});await updateProfile();}catch(err){console.warn(err);}});
window.addEventListener('pagehide',()=>{if(currentUser&&db){const elapsed=Math.floor((Date.now()-sessionStarted)/1000)-sessionSeconds;if(elapsed>0)updateDoc(doc(db,'users',currentUser.uid),{totalSeconds:increment(elapsed)}).catch(()=>{});}});
chatForm.addEventListener('submit',async e=>{e.preventDefault();const text=chatInput.value.trim();if(!text||!currentUser||!db)return;chatSend.disabled=true;try{await addDoc(collection(db,'messages'),{uid:currentUser.uid,username:chatUsername,text,room:activeChatRoom,createdAt:serverTimestamp()});chatInput.value='';}catch(err){chatNotice('Message not sent: '+readableChatError(err));}finally{chatSend.disabled=false;chatInput.focus();}});
