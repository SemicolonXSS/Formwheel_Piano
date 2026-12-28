import {getAuth,signInAnonymously} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import {getDatabase, ref, get, set, onValue, runTransaction, onDisconnect} from "https://www.gstatic.com/firebasejs/12.1.0/firebase-database.js";

const firebaseConfig={
  apiKey:"AIzaSyBreTSe1m0-xlbF4aupnU5isRZCihR25IE",
  authDomain:"formwheel.firebaseapp.com",
  databaseURL:"https://formwheel-default-rtdb.firebaseio.com",
  projectId:"formwheel",
  storageBucket:"formwheel.firebasestorage.app",
  messagingSenderId:"431583088241",
  appId:"1:431583088241:web:74e0e34ea1e3e1170c55d0",
  measurementId:"G-T372YXDF8D"
};

const app=initializeApp(firebaseConfig);
const db=getDatabase(app);
const auth=getAuth(app);
let authPending=null;
async function requireOnlineIdentity(){
  await withTimeout(auth.authStateReady());
  if(!auth.currentUser){
    authPending??=signInAnonymously(auth).finally(()=>{authPending=null});
    await withTimeout(authPending);
  }
  if(!auth.currentUser?.uid)throw new Error("Firebase 인증을 완료하지 못했습니다.");
  clientId=auth.currentUser.uid;
  return clientId;
}
window.__fwBooted=true;

onValue(ref(db,".info/connected"),snap=>{
  const el=document.getElementById("conn");
  if(!el)return;
  const ok=snap.val()===true;
  el.textContent=ok?"🟢 서버 연결됨":"🔴 서버에 연결되지 않음 (연결 중이거나 databaseURL/네트워크 문제)";
  el.style.color=ok?"#16a34a":"#b91c1c";
});

/* ---------- 상수 ---------- */
const ROOT="pianoRooms";
const NATURAL=[
  {name:"도",semi:0},{name:"레",semi:2},{name:"미",semi:4},{name:"파",semi:5},
  {name:"솔",semi:7},{name:"라",semi:9},{name:"시",semi:11}
];
const SEMI_NAMES=["도","도♯","레","레♯","미","파","파♯","솔","솔♯","라","라♯","시"];
const ALL_NOTES=SEMI_NAMES.map((name,semi)=>({name,semi}));
const COLORS=["c0","c1","c2","c3"];

/* 아이템 종류. def = 기본으로 사용 여부 */
const ITEM_TYPES=[
  {key:"sharp",label:"#",name:"샤프",desc:"목표 음을 반음 올립니다.",def:true},
  {key:"flat",label:"♭",name:"플랫",desc:"목표 음을 반음 내립니다.",def:true},
  {key:"reroll",label:"🎲",name:"다시 뽑기",desc:"뽑은 계이름 카드를 버리고 다시 뽑습니다.",def:false},
  {key:"shield",label:"🛡",name:"방어",desc:"상대 말과 충돌해도 밀려나지 않습니다. 충돌 시 자동으로 1장 사용됩니다.",def:false},
  {key:"again",label:"⏭",name:"한 번 더",desc:"이번 이동 후 한 번 더 내 차례가 됩니다. (이동당 1장)",def:false}
];
const QUEUE_ITEM={"#":"sharp","b":"flat","again":"again"};
const SHARP_PCS=[1,3,6,8,10];

/* 특별 룰 (방장이 켜고 끔) */
const RULE_TYPES=[
  {key:"safeDo",label:"🏠",name:"도 칸은 안전지대",desc:"도 칸에 도착하면 충돌이 일어나지 않아, 상대 말과 같은 칸을 함께 쓸 수 있습니다."},
  {key:"semitoneBonus",label:"🎹",name:"반음 칸 보너스",desc:"반음(♯) 칸에 도착하면 아이템 1장을 얻습니다. (아이템을 사용 중일 때)"},
  {key:"hitReward",label:"💥",name:"충돌 보상",desc:"충돌로 상대 말을 밀어내면 아이템 1장을 얻습니다. (아이템을 사용 중일 때)"},
  {key:"sameNoteAgain",label:"🔁",name:"같은 음 연속 보너스",desc:"바로 전 차례와 같은 계이름 카드를 뽑아 이동하면 한 번 더 진행합니다."},
  {key:"exactFinish",label:"🎯",name:"정확히 도착해야 통과",desc:"시작 칸을 지나치는 이동은 할 수 없고, 정확히 도착해야 통과합니다. 움직일 수 있는 말이 없으면 차례가 넘어갑니다."},
  {key:"doLandingBonus",label:"🏠",name:"도 착지 보너스",desc:"도를 지나가는 것이 아니라 도 칸에 정확히 도착하면 아이템 1장을 얻습니다."},
  {key:"collisionSteal",label:"🧲",name:"충돌 아이템 강탈",desc:"상대 말을 밀어내는 데 성공하면 상대가 가진 아이템 1장을 무작위로 빼앗습니다."},
  {key:"sharpAgain",label:"⚡",name:"반음 추가 턴",desc:"♯ 칸에 도착하면 아이템 대신 한 번 더 진행합니다. 반음 칸 보너스와 함께 사용할 수 있습니다."},
  {key:"doublePass",label:"🎁",name:"도 통과 2배 보상",desc:"도를 지날 때 받는 아이템 보상이 2배가 됩니다."}
];

/* ---------- 게임 설정 ---------- */
function normalizeSettings(raw){
  const r=raw||{};
  const clamp=(v,lo,hi,d)=>{
    v=Number(v);
    return Number.isFinite(v)?Math.min(hi,Math.max(lo,Math.round(v))):d;
  };
  const cfg={
    pieces:clamp(r.pieces,1,6,4),
    octaves:clamp(r.octaves,1,6,4),
    cardRange:r.cardRange==="all"?"all":"natural",
    collisionBack:clamp(r.collisionBack,0,2,1),
    passReward:clamp(r.passReward,0,3,1),
    itemLimit:clamp(r.itemLimit,0,3,0),
    shieldMode:r.shieldMode==="auto"?"auto":"ask",
    houseRules:String(r.houseRules||"").slice(0,200),
    goal:0,
    rules:{},
    itemsOn:{},
    itemsStart:{}
  };
  cfg.goal=clamp(r.goal,0,cfg.pieces,0);
  if(cfg.goal>=cfg.pieces)cfg.goal=0; // 0 = 전부 통과
  ITEM_TYPES.forEach(t=>{
    const on=r.itemsOn&&r.itemsOn[t.key]!==undefined?!!r.itemsOn[t.key]:t.def;
    cfg.itemsOn[t.key]=on;
    cfg.itemsStart[t.key]=clamp(r.itemsStart&&r.itemsStart[t.key],0,5,0);
  });
  RULE_TYPES.forEach(t=>{
    cfg.rules[t.key]=!!(r.rules&&r.rules[t.key]);
  });
  return cfg;
}
const DEFAULT_SETTINGS=normalizeSettings({});

/* 탭을 열 때마다 새 ID */
let clientId=(crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Date.now().toString(36));

let roomCode="";
let roomRef=null;
let unsubscribe=null;
let myName="";
let roomData=null;
let selectedPiece=0;
let busy=false;
let boardTrack=0;
let mode="online";

window.goHome=()=>location.href="https://semicolonxss.github.io/Formwheel/";
window.createRoom=createRoom;
window.joinRoom=joinRoom;
window.hostStartGame=hostStartGame;
window.leaveRoom=leaveRoom;
window.copyRoomCode=copyRoomCode;
window.drawNote=drawNote;
window.toggleItem=toggleItem;
window.useReroll=useReroll;
window.selectPiece=selectPiece;
window.moveSelected=moveSelected;
window.openSettings=openSettings;
window.closeSettings=closeSettings;
window.saveSettings=saveSettings;
window.resetSettingsForm=resetSettingsForm;
window.onPiecesChange=onPiecesChange;

const S=()=>roomData?.settings||DEFAULT_SETTINGS;
const trackLen=()=>12*S().octaves;

/* ---------- 유틸 ---------- */
function withTimeout(p,ms=12000){
  return Promise.race([
    p,
    new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),ms))
  ]);
}

function explainError(e){
  const raw=String((e&&(e.code||e.message))||e);
  if(/permission/i.test(raw)){
    return "Firebase 보안 규칙 때문에 접근이 거부되었습니다. 로그인과 방 코드를 확인하세요. 예전 버전의 방이라면 새 방을 만들어 주세요.";
  }
  if(/timeout/i.test(raw)){
    return "서버 응답이 없습니다.\n인터넷 연결, databaseURL 설정, 방화벽/VPN을 확인해주세요.";
  }
  if(/offline|network|unavailable|disconnected/i.test(raw)){
    return "Firebase 서버에 연결할 수 없습니다. 인터넷 연결을 확인해주세요.";
  }
  return "오류가 발생했습니다: "+raw;
}

function showError(text){
  ["error","lobbyError","settingsError"].forEach(id=>{
    const el=document.getElementById(id);
    if(el){el.textContent=text;el.style.display="block";}
  });
}
function clearError(){
  ["error","lobbyError","settingsError"].forEach(id=>{
    const el=document.getElementById(id);
    if(el)el.style.display="none";
  });
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));
}
const range=(a,b)=>Array.from({length:Math.max(0,b-a+1)},(_,i)=>a+i);
const zeroItems=()=>Object.fromEntries(ITEM_TYPES.map(t=>[t.key,0]));

/* Firebase는 null/빈 배열을 저장하지 않아서 읽어오면 필드가 사라진다.
   항상 같은 모양으로 맞춰서 사용한다. */
function toArray(v){
  if(Array.isArray(v))return v;
  if(v&&typeof v==="object")return Object.values(v);
  return [];
}
function normalize(d){
  if(!d)return null;
  d.settings=normalizeSettings(d.settings);
  d.players=toArray(d.players);
  d.players.forEach(p=>{
    p.pieces=toArray(p.pieces);
    p.items=Object.assign(zeroItems(),p.items||{});
  });
  d.itemQueue=toArray(d.itemQueue);
  d.logs=toArray(d.logs);
  d.drawn=d.drawn||null;
  d.winner=d.winner||null;
  d.current=d.current||0;
  d.pending=d.pending||null;
  if(d.pending)d.pending.victims=toArray(d.pending.victims);
  return d;
}

/* 트랜잭션 헬퍼 (첫 실행에서 current가 null이면 그대로 반환 → 서버 값으로 재시도) */
function tx(ref_,fn){
  return runTransaction(ref_,cur=>{
    if(cur===null)return cur;
    normalize(cur);
    const result=fn(cur);
    if(result?.logs)result.logs=result.logs.slice(-80);
    return result;
  });
}

function makeCode(){
  return String(Math.floor(1000+Math.random()*9000));
}

function makePlayer(name){
  return {
    id:clientId,
    name:(name||"플레이어").trim().slice(0,12),
    items:zeroItems(),
    lastSemi:-1,
    pieces:range(1,DEFAULT_SETTINGS.pieces).map(()=>({pos:0,done:false}))
  };
}

function initialState(players){
  return {
    phase:"lobby",
    hostId:players[0].id,
    current:0,
    drawn:null,
    itemQueue:[],
    players,
    winner:null,
    settings:DEFAULT_SETTINGS,
    logs:[`${players[0].name}이 방을 만들었습니다.`]
  };
}

function drawCard(cfg){
  if(mode==='tutorial')return tutorialStep===5?{name:'도',semi:0}:{name:'파',semi:5};
  const pool=cfg.cardRange==="all"?ALL_NOTES:NATURAL;
  return pool[Math.floor(Math.random()*pool.length)];
}

/* 아이템 지급 (사용 중인 아이템 중 무작위) */
function grantItems(current,p,n,why){
  const pool=ITEM_TYPES.filter(t=>current.settings.itemsOn[t.key]);
  if(!pool.length||n<=0)return;
  const got=[];
  for(let k=0;k<n;k++){
    const t=pool[Math.floor(Math.random()*pool.length)];
    p.items[t.key]+=1;
    got.push(`${t.label} ${t.name}`);
  }
  current.logs.push(`${p.name}이(가) ${why} 아이템을 얻었습니다: ${got.join(", ")}`);
}

/* 충돌로 상대 말 밀어내기 */
function knockback(current,byIdx,oi,oj){
  const cfg=current.settings;
  const by=current.players[byIdx];
  const op=current.players[oi];
  const other=op.pieces[oj];
  other.pos=Math.max(0,other.pos-12*cfg.collisionBack);
  current.logs.push(`⚔️ ${by.name}이(가) ${op.name}의 말 ${oj+1}과 충돌! 상대 말이 ${cfg.collisionBack}옥타브 뒤로 이동합니다.`);
  if(cfg.rules.hitReward)grantItems(current,by,1,"충돌 보상으로");
}

function advanceTurn(current){
  current.current=(current.current+1)%current.players.length;
  current.logs.push(`${current.players[current.current].name}의 차례입니다.`);
}

function setBusy(v){
  busy=v;
  ["createBtn","joinBtn"].forEach(id=>{
    const el=document.getElementById(id);
    if(el)el.disabled=v;
  });
}

/* ---------- 방 만들기 / 참가 ---------- */
async function createRoom(){
  if(busy)return;
  clearError();
  myName=(document.getElementById("myName").value.trim()||"플레이어 1").slice(0,12);
  setBusy(true);
  try{
    await requireOnlineIdentity();
    let code="", r=null;
    for(let i=0;i<20;i++){
      const candidate=makeCode(), target=ref(db,ROOT+"/"+candidate);
      try{
        const snap=await withTimeout(get(target));
        if(snap.exists())continue;
        const initial={...initialState([makePlayer(myName)]),authVersion:2};
        const result=await withTimeout(runTransaction(target,cur=>cur===null?initial:undefined,{applyLocally:false}));
        if(result.committed&&result.snapshot.exists()){code=candidate;r=target;break;}
      }catch(e){if(!/permission/i.test(String(e?.code||e?.message||e)))throw e;}
    }
    if(!r){showError("안전한 방을 만들 수 없습니다. 익명 로그인과 새 Piano Rules 적용 여부를 확인해주세요.");return;}
    roomCode=code;
    roomRef=r;
    mode="online";
    await openListener();
    if(!roomData||roomData.phase==="lobby")showLobby();
  }catch(e){
    console.error(e);
    showError(explainError(e));
  }finally{
    setBusy(false);
  }
}

async function joinRoom(){
  if(busy)return;
  clearError();
  myName=(document.getElementById("myName").value.trim()||"플레이어").slice(0,12);
  const code=document.getElementById("joinCode").value.trim();
  if(!/^\d{4}$/.test(code)){showError("4자리 방 코드를 입력해주세요.");return}
  setBusy(true);
  try{
    await requireOnlineIdentity();
    const r=ref(db,ROOT+"/"+code);
    let joined=false;
    for(let attempt=0;attempt<5;attempt++){
      const snap=await withTimeout(get(r));
      if(!snap.exists()){showError(`${code}번 방을 찾을 수 없습니다.`);return;}
      const current=normalize(snap.val());
      if(current.authVersion!==2){showError("이전 버전 방입니다. 방장에게 새 방을 요청해 주세요.");return;}
      if(current.players.some(p=>p.id===clientId)){joined=true;break;}
      if(current.phase!=="lobby"){showError("이미 시작된 게임입니다.");return;}
      if(current.players.length>=4){showError("방이 가득 찼습니다. 최대 4명입니다.");return;}
      const seat=ref(db,ROOT+"/"+code+"/players/"+current.players.length);
      try{
        const result=await withTimeout(runTransaction(seat,cur=>cur===null?makePlayer(myName):undefined,{applyLocally:false}));
        if(result.committed){joined=true;break;}
      }catch(e){if(!/permission/i.test(String(e?.code||e?.message||e)))throw e;}
    }
    if(!joined){showError("방 참가에 실패했습니다. 방 상태 또는 새 Firebase Rules를 확인해주세요.");return;}
    roomCode=code;
    roomRef=r;
    mode="online";
    await openListener();
    if(!roomData||roomData.phase==="lobby")showLobby();
  }catch(e){
    console.error(e);
    showError(explainError(e));
  }finally{
    setBusy(false);
  }
}

async function openListener(){
 if(mode!=="solo"){
   const presence=ref(db,ROOT+"/"+roomCode+"/presence/"+clientId);
   await withTimeout(onDisconnect(presence).set(false));
   await withTimeout(set(presence,true));
 }
  if(unsubscribe)unsubscribe();
  unsubscribe=onValue(roomRef,snap=>{
    roomData=normalize(snap.val());
    if(!roomData){
      alert("방이 삭제되었습니다.");
      location.reload();
      return;
    }
    if(mode!=="solo"&&!roomData.players.some(p=>p.id===clientId)){
      alert("이 방에서 참가 정보가 삭제되었습니다. 다시 참가해주세요.");
      location.reload();return;
    }
    if(mode!=="solo"&&roomData.phase!=="finished"&&(roomData.players||[]).some(p=>roomData.presence?.[p.id]===false&&p.id!==clientId)){
      applyTx(current=>{
        const gone=current.players.find(p=>current.presence?.[p.id]===false&&p.id!==clientId);
        if(!gone)return;
        if(current.phase==="lobby"){
          current.players=current.players.filter(p=>p.id!==gone.id);
          if(current.hostId===gone.id)current.hostId=current.players[0]?.id||"";
          current.presence=current.presence||{};delete current.presence[gone.id];
        }else if(current.phase==="game"){
          current.phase="finished";current.winner="연결 종료 · 게임 종료";current.pending=null;
        }else return;
        return current;
      }).catch(err=>showError(explainError(err)));return;
    }
    if(roomData.phase==="lobby")showLobby();
    else showGame();
    updateUI();
    if(roomData.winner&&mode!=="tutorial")showWinner(roomData.winner);
  },err=>{
    console.error(err);
    showError(explainError(err));
  });
}

/* ---------- 로비 ---------- */
function showLobby(){
  document.getElementById("roomMenu").style.display="none";
  document.getElementById("lobby").style.display="block";
  document.getElementById("setup").style.display="block";
  document.getElementById("game").style.display="none";
  document.getElementById("lobbyCode").textContent=mode==="solo"?"🤖":(roomCode||"----");
  document.querySelector("#lobby .roomHint").innerHTML=mode==="solo"
    ?"컴퓨터와 함께하는 솔로 게임입니다.<br>설정을 확인한 뒤 게임을 시작하세요."
    :"친구에게 이 4자리 코드를 알려주세요.<br>같은 코드를 입력하면 실시간으로 같은 게임에 들어옵니다.";
  renderLobbyPlayers();
}

function settingsSummaryHtml(c){
  const on=ITEM_TYPES.filter(t=>c.itemsOn[t.key]);
  const items=on.length
    ? on.map(t=>`${t.label} ${t.name}${c.itemsStart[t.key]?` (시작 ${c.itemsStart[t.key]}장)`:""}`).join(" · ")
    : "없음";
  const rules=RULE_TYPES.filter(r=>c.rules[r.key]).map(r=>`${r.label} ${r.name}`);
  let h=`<b>⚙️ 게임 설정</b><br>`
    +`말 ${c.pieces}개 · ${c.goal?`${c.goal}개 통과하면 승리`:"전부 통과하면 승리"}<br>`
    +`판 ${c.octaves}옥타브 (${c.octaves*12}칸) · 카드 ${c.cardRange==="all"?"반음 포함 12개":"자연음 7개"}<br>`
    +`충돌 ${c.collisionBack?`${c.collisionBack}옥타브 뒤로`:"페널티 없음"} · 도 통과 보상 ${c.passReward?`${c.passReward}장`:"없음"}<br>`
    +`아이템: ${items}`;
  if(c.itemsOn.shield&&c.collisionBack>0)h+=`<br>🛡 방어: ${c.shieldMode==="auto"?"충돌 시 자동 사용":"충돌 시 직접 선택"}`;
  h+=`<br>이동당 아이템: ${c.itemLimit?`${c.itemLimit}장까지`:"제한 없음"}`;
  h+=`<br>✨ 특별 룰: ${rules.length?rules.join(" · "):"없음"}`;
  if(c.houseRules)h+=`<br>📝 ${escapeHtml(c.houseRules)}`;
  return h;
}

function renderLobbyPlayers(){
  if(!roomData)return;
  const players=roomData.players;
  const el=document.getElementById("waitingPlayers");
  el.innerHTML=players.map((p,i)=>
    `<div class="waitPlayer">${i===0?"👑 ":""}${p.isBot?"🤖 ":""}${escapeHtml(p.name)}${p.id===clientId?" (나)":""}</div>`
  ).join("");
  const host=roomData.hostId===clientId;
  const btn=document.getElementById("startGameBtn");
  btn.style.display=host?"block":"none";
  btn.disabled=players.length<2;
  btn.textContent=players.length<2?"👥 2명 이상 필요":"🎮 게임 시작";
  document.getElementById("settingsBtn").style.display=host?"block":"none";
  document.getElementById("settingsSummary").innerHTML=settingsSummaryHtml(roomData.settings);
}

async function hostStartGame(){
  if(!roomData||roomData.hostId!==clientId)return;
  clearError();
  try{
    await applyTx(current=>{
      if(current.hostId!==clientId||current.phase!=="lobby")return;
      if(current.players.length<2)return;
      const cfg=current.settings;
      current.players.forEach(p=>{
        p.pieces=range(1,cfg.pieces).map(()=>({pos:0,done:false}));
        p.lastSemi=-1;
        p.items=zeroItems();
        ITEM_TYPES.forEach(t=>{
          if(cfg.itemsOn[t.key])p.items[t.key]=cfg.itemsStart[t.key];
        });
      });
      current.phase="game";
      current.current=0;
      current.pending=null;
      current.drawn=null;
      current.itemQueue=[];
      current.logs.push("🎵 게임이 시작되었습니다!");
      return current;
    });
  }catch(e){
    console.error(e);
    showError(explainError(e));
  }
}

async function leaveRoom(){
  if(mode==="solo"){
    location.reload();
    return;
  }
  if(unsubscribe){unsubscribe();unsubscribe=null;}
  if(roomRef){
    try{
      const snapshot=await withTimeout(get(roomRef));
      const state=normalize(snapshot.val());
      if(state?.phase==="lobby"){
        await withTimeout(tx(roomRef,current=>{
          if(current.phase!=="lobby"||!current.players.some(p=>p.id===clientId))return;
          current.players=current.players.filter(p=>p.id!==clientId);
          if(current.players.length===0)return null;
          current.presence=current.presence||{};delete current.presence[clientId];
          if(current.hostId===clientId){
            current.hostId=current.players[0].id;
            current.logs.push(`${current.players[0].name}이 새 호스트가 되었습니다.`);
          }
          return current;
        }),6000);
      }else if(state?.players.some(p=>p.id===clientId)){
        await withTimeout(set(ref(db,ROOT+"/"+roomCode+"/presence/"+clientId),false),6000);
      }
    }catch(e){console.error(e);}
  }
  location.reload();
}

/* ---------- 솔로 모드 ---------- */
const DIFF_LABEL={easy:"쉬움",normal:"보통",hard:"어려움",extreme:"익스트림"};

function isExtremeUnlocked(){
  return localStorage.getItem("formwheel_piano_extreme_unlocked")==="1";
}

function refreshSoloDifficulty(){
  const opt=document.getElementById("soloExtremeOption");
  const hint=document.getElementById("soloUnlockHint");
  const unlocked=isExtremeUnlocked();
  if(opt){
    opt.disabled=!unlocked;
    opt.textContent=unlocked?"🔥 익스트림":"🔒 익스트림 (어려움 클리어 필요)";
  }
  if(hint){
    hint.innerHTML=unlocked
      ?"🔥 <b>익스트림</b> 난이도가 해금되어 있습니다. 더욱 강한 AI와 대결하세요!"
      :"💡 어려움 난이도를 클리어하면 <b>익스트림</b> 봇이 해금됩니다.";
  }
}

window.openSoloModal=function(){
  clearError();
  refreshSoloDifficulty();
  document.getElementById("soloModal").style.display="flex";
};
window.closeSoloModal=function(){
  document.getElementById("soloModal").style.display="none";
};

function makeBotPlayer(name,difficulty,i){
  return {
    id:"bot-"+i,
    name,
    isBot:true,
    difficulty,
    items:zeroItems(),
    lastSemi:-1,
    pieces:range(1,DEFAULT_SETTINGS.pieces).map(()=>({pos:0,done:false}))
  };
}

window.startSolo=function(){
  clearError();
  myName=(document.getElementById("myName").value.trim()||"플레이어").slice(0,12);
  const count=Number(document.getElementById("solo_count").value)||1;
  const diff=document.getElementById("solo_diff").value;
  if(diff==="extreme"&&!isExtremeUnlocked()){
    alert("🔒 익스트림은 어려움 난이도를 먼저 클리어하면 해금됩니다.");
    refreshSoloDifficulty();
    return;
  }
  mode="solo";
  roomCode="SOLO";
  roomRef=null;
  if(unsubscribe){unsubscribe();unsubscribe=null;}
  const human=makePlayer(myName);
  const bots=range(1,count).map(i=>makeBotPlayer(`컴퓨터 ${i} (${DIFF_LABEL[diff]})`,diff,i));
  roomData=normalize(initialState([human,...bots]));
  roomData.soloDifficulty=diff;
  roomData.soloHumanId=human.id;
  window.closeSoloModal();
  showLobby();
};

/* Firebase(온라인) 또는 로컬(솔로) 상태 변경을 하나의 인터페이스로 처리 */
async function applyTx(fn){
  if(mode==="solo"||mode==="tutorial"){
    if(!roomData)return {committed:false};
    const result=fn(roomData);
    if(result===undefined)return {committed:false};
    roomData=normalize(result);
    if(mode==="tutorial")roomData.current=0;
    renderLocal();
    return {committed:true};
  }
  return await withTimeout(tx(roomRef,fn));
}

function renderLocal(){
  if(!roomData)return;
  if(roomData.phase==="lobby")showLobby();
  else showGame();
  updateUI();
  if(roomData.winner&&mode!=="tutorial")showWinner(roomData.winner);
  scheduleBotTurnIfNeeded();
}

let botThinking=false;
function scheduleBotTurnIfNeeded(){
  if(mode!=="solo"||!roomData||roomData.winner||botThinking)return;
  if(roomData.pending)return; // 사람 플레이어가 방어 여부를 정할 차례
  const cur=roomData.players[roomData.current];
  if(!cur||!cur.isBot)return;
  botThinking=true;
  if(roomData.drawn===null){
    setTimeout(()=>{botThinking=false;botDraw();},650);
  }else{
    setTimeout(()=>{botThinking=false;botAct();},900);
  }
}

async function botDraw(){
  if(mode!=="solo"||!roomData||roomData.winner||roomData.pending)return;
  const idx=roomData.current;
  const p=roomData.players[idx];
  if(!p||!p.isBot||roomData.drawn!==null)return;
  await applyTx(current=>{
    if(current.current!==idx||current.drawn||current.winner||current.pending)return;
    const card=drawCard(current.settings);
    current.drawn=card;
    current.itemQueue=[];
    current.logs.push(`${current.players[idx].name} → ${card.name} 카드`);
    return current;
  });
}

/* AI의 이동 결정. 난이도에 따라 아이템 조합을 탐색하는 범위와
   다시 뽑기 사용 여부가 달라진다. */
async function botAct(){
  if(mode!=="solo"||!roomData||roomData.winner||roomData.pending)return;
  const idx=roomData.current;
  const p=roomData.players[idx];
  if(!p||!p.isBot||roomData.drawn===null)return;
  const cfg=roomData.settings;
  const TR=12*cfg.octaves;
  const diff=p.difficulty||"normal";
  const card=roomData.drawn;

  function destFor(sharpN,flatN,pieceIdx){
    const piece=p.pieces[pieceIdx];
    if(piece.done)return null;
    let t=card.semi+sharpN-flatN;
    t=((t%12)+12)%12;
    const dest=nextDestination(piece.pos,t);
    if(cfg.rules.exactFinish&&dest>TR)return null;
    return dest;
  }

  function scoreOption(sharpN,flatN,again,pieceIdx,dest){
    let score=dest-p.pieces[pieceIdx].pos;
    if(dest>=TR)score+=500;
    if(dest<TR&&!(cfg.rules.safeDo&&dest%12===0)){
      roomData.players.forEach((op,oi)=>{
        if(oi===idx)return;
        op.pieces.forEach(other=>{
          if(!other.done&&other.pos===dest)score+=(diff==="extreme"?140:80);
        });
      });
    }
    if(cfg.rules.doLandingBonus&&dest<TR&&dest%12===0)score+=35;
    if(cfg.rules.sharpAgain&&dest<TR&&SHARP_PCS.includes(dest%12))score+=45;
    const used=sharpN+flatN+(again?1:0);
    score-=used*(diff==="extreme"?4:8);
    if(again)score+=(diff==="extreme"?90:60);
    return score;
  }

  // 난이도별로 시도해볼 아이템 조합을 만든다
  let combos=[{sharp:0,flat:0}];
  if(diff!=="easy"){
    const maxS=p.items.sharp||0,maxF=p.items.flat||0;
    const limit=cfg.itemLimit;
    const within=n=>limit<=0||n<=limit;
    if(cfg.itemsOn.sharp&&maxS>0){
      const top=diff==="extreme"?maxS:diff==="hard"?maxS:1;
      for(let ss=1;ss<=top;ss++)if(within(ss))combos.push({sharp:ss,flat:0});
    }
    if(cfg.itemsOn.flat&&maxF>0){
      const top=diff==="extreme"?maxF:diff==="hard"?maxF:1;
      for(let ff=1;ff<=top;ff++)if(within(ff))combos.push({sharp:0,flat:ff});
    }
    if((diff==="hard"||diff==="extreme")&&cfg.itemsOn.sharp&&cfg.itemsOn.flat&&maxS>0&&maxF>0){
      for(let ss=1;ss<=maxS;ss++)for(let ff=1;ff<=maxF;ff++)if(within(ss+ff))combos.push({sharp:ss,flat:ff});
    }
  }
  if(cfg.itemsOn.again&&p.items.again>0&&diff!=="easy"){
    const limit=cfg.itemLimit;
    combos.slice().forEach(c=>{
      const n=c.sharp+c.flat+1;
      if(limit<=0||n<=limit)combos.push(Object.assign({},c,{again:true}));
    });
  }

  let best=null;
  combos.forEach(c=>{
    for(let pi=0;pi<p.pieces.length;pi++){
      const dest=destFor(c.sharp,c.flat,pi);
      if(dest===null)continue;
      const sc=scoreOption(c.sharp,c.flat,!!c.again,pi,dest);
      if(!best||sc>best.score){
        best={score:sc,sharp:c.sharp,flat:c.flat,again:!!c.again,piece:pi};
      }
    }
  });

  const canReroll=cfg.itemsOn.reroll&&p.items.reroll>0;
  const noLegal=!best;
  const weak=best&&best.score<=0;
  const shouldReroll=canReroll&&(
    diff==="extreme"?(noLegal||weak):
    diff==="hard"?(noLegal||weak):
    diff==="normal"?noLegal:false
  );
  if(shouldReroll){
    await applyTx(current=>{
      if(current.current!==idx||!current.drawn||current.winner||current.pending)return;
      const pl=current.players[idx];
      if(!(pl.items.reroll>0))return;
      pl.items.reroll-=1;
      const nc=drawCard(current.settings);
      current.drawn=nc;
      current.itemQueue=[];
      current.logs.push(`🎲 ${pl.name}이(가) 다시 뽑기를 사용했습니다 → ${nc.name} 카드`);
      return current;
    });
    setTimeout(()=>botAct(),900);
    return;
  }

  if(!best){
    const firstIdx=p.pieces.findIndex(x=>!x.done);
    await botSubmitMove(idx,firstIdx<0?0:firstIdx,[]);
    return;
  }
  const queue=[];
  for(let i=0;i<best.sharp;i++)queue.push("#");
  for(let i=0;i<best.flat;i++)queue.push("b");
  if(best.again)queue.push("again");
  await botSubmitMove(idx,best.piece,queue);
}

async function botSubmitMove(idx,pieceIdx,queue){
  await applyTx(current=>{
    if(current.current!==idx||!current.drawn||current.winner||current.pending)return;
    return performMove(current,idx,pieceIdx,queue);
  });
}

/* ---------- 게임 설정 창 ---------- */
function fillSelect(id,opts,val){
  const el=document.getElementById(id);
  el.innerHTML=opts.map(([v,l])=>`<option value="${v}" ${String(v)===String(val)?"selected":""}>${l}</option>`).join("");
}
const val=id=>document.getElementById(id).value;

function rebuildGoal(pieces,cur){
  const opts=[[0,"전부 통과"]].concat(range(1,pieces-1).map(n=>[n,`${n}개 통과`]));
  fillSelect("set_goal",opts,cur>0&&cur<pieces?cur:0);
}
function onPiecesChange(){
  rebuildGoal(Number(val("set_pieces")),Number(val("set_goal")));
}

function fillSettingsForm(c){
  fillSelect("set_pieces",range(1,6).map(n=>[n,`${n}개`]),c.pieces);
  rebuildGoal(c.pieces,c.goal);
  fillSelect("set_octaves",range(1,6).map(n=>[n,`${n}옥타브 (${n*12}칸)`]),c.octaves);
  fillSelect("set_cards",[["natural","자연음 7개 (도레미파솔라시)"],["all","반음 포함 12개"]],c.cardRange);
  fillSelect("set_collision",[[0,"페널티 없음"],[1,"1옥타브 뒤로"],[2,"2옥타브 뒤로"]],c.collisionBack);
  fillSelect("set_reward",range(0,3).map(n=>[n,n?`${n}장`:"없음"]),c.passReward);
  fillSelect("set_shield",[["ask","충돌 시 직접 선택"],["auto","자동으로 사용"]],c.shieldMode);
  fillSelect("set_limit",[[0,"제한 없음"],[1,"1장까지"],[2,"2장까지"],[3,"3장까지"]],c.itemLimit);
  document.getElementById("set_items").innerHTML=ITEM_TYPES.map(t=>`
    <div class="setItem">
      <div class="top">
        <label class="chk"><input type="checkbox" id="on_${t.key}" ${c.itemsOn[t.key]?"checked":""}> ${t.label} ${t.name}</label>
        <span style="font-size:13px;white-space:nowrap">시작 <select id="st_${t.key}" style="width:auto;padding:6px 8px">${range(0,5).map(n=>`<option value="${n}" ${n===c.itemsStart[t.key]?"selected":""}>${n}</option>`).join("")}</select> 장</span>
      </div>
      <small>${t.desc}</small>
    </div>`).join("");
  document.getElementById("set_rules").innerHTML=RULE_TYPES.map(t=>`
    <div class="setItem">
      <div class="top">
        <label class="chk"><input type="checkbox" id="rl_${t.key}" ${c.rules[t.key]?"checked":""}> ${t.label} ${t.name}</label>
      </div>
      <small>${t.desc}</small>
    </div>`).join("");
  document.getElementById("set_memo").value=c.houseRules||"";
}

function openSettings(){
  if(!roomData||roomData.hostId!==clientId||roomData.phase!=="lobby")return;
  clearError();
  fillSettingsForm(roomData.settings);
  document.getElementById("settingsModal").style.display="flex";
}
function closeSettings(){
  document.getElementById("settingsModal").style.display="none";
}
function resetSettingsForm(){
  fillSettingsForm(DEFAULT_SETTINGS);
}

async function saveSettings(){
  if(!roomData||roomData.hostId!==clientId)return;
  const raw={
    pieces:Number(val("set_pieces")),
    goal:Number(val("set_goal")),
    octaves:Number(val("set_octaves")),
    cardRange:val("set_cards"),
    collisionBack:Number(val("set_collision")),
    passReward:Number(val("set_reward")),
    shieldMode:val("set_shield"),
    itemLimit:Number(val("set_limit")),
    houseRules:val("set_memo").trim(),
    rules:{},
    itemsOn:{},
    itemsStart:{}
  };
  RULE_TYPES.forEach(t=>{
    raw.rules[t.key]=document.getElementById("rl_"+t.key).checked;
  });
  ITEM_TYPES.forEach(t=>{
    raw.itemsOn[t.key]=document.getElementById("on_"+t.key).checked;
    raw.itemsStart[t.key]=Number(val("st_"+t.key));
  });
  const cfg=normalizeSettings(raw);
  try{
    const res=await applyTx(current=>{
      if(current.hostId!==clientId||current.phase!=="lobby")return;
      current.settings=cfg;
      current.logs.push("⚙️ 방장이 게임 설정을 변경했습니다.");
      return current;
    });
    if(!res.committed){
      document.getElementById("settingsError").textContent="설정을 저장하지 못했습니다. 게임이 이미 시작되었거나 방장이 아닙니다.";
      document.getElementById("settingsError").style.display="block";
      return;
    }
    closeSettings();
  }catch(e){
    console.error(e);
    const el=document.getElementById("settingsError");
    el.textContent=explainError(e);
    el.style.display="block";
  }
}

/* ---------- 게임 화면 ---------- */
function showGame(){
  closeSettings();
  document.querySelector(".roomBar").style.display=mode==="tutorial"?"none":"flex";
  document.getElementById("setup").style.display="none";
  document.getElementById("game").style.display="block";
  document.getElementById("gameRoomCode").textContent=mode==="tutorial"?"🎓 연습":mode==="solo"?"🤖 솔로":roomCode;
  document.getElementById("copyCodeBtn").style.display=mode!=="online"?"none":"inline-block";
  if(boardTrack!==trackLen())buildBoard();
}

async function copyRoomCode(){
  try{
    await navigator.clipboard.writeText(roomCode);
    alert("방 코드가 복사되었습니다: "+roomCode);
  }catch(e){
    alert("방 코드: "+roomCode);
  }
}

function myIndex(){
  return (roomData?.players||[]).findIndex(p=>p.id===clientId);
}

function updateUI(){
  if(!roomData)return;
  if(roomData.phase==="lobby"){renderLobbyPlayers();return}

  const cfg=roomData.settings;
  const TR=trackLen();
  const players=roomData.players;
  const current=roomData.current;
  const meIndex=myIndex();
  const isMyTurn=meIndex===current;
  const drawn=roomData.drawn;
  const queue=roomData.itemQueue;
  const pd=roomData.pending;
  const me=players[meIndex];
  const enabledItems=ITEM_TYPES.filter(t=>cfg.itemsOn[t.key]);
  const tgt=targetSemi();
  const limit=cfg.itemLimit;

  // 선택한 말 / 이동 가능 여부 (정확히 도착 룰)
  let legalArr=[];
  if(me){
    legalArr=me.pieces.map(pc=>pc.done?false:(!cfg.rules.exactFinish||tgt===null||nextDestination(pc.pos,tgt)<=TR));
    const sp=me.pieces[selectedPiece];
    if(!sp||sp.done){
      const f=me.pieces.findIndex(x=>!x.done);
      selectedPiece=f<0?0:f;
    }
    if(drawn&&isMyTurn&&legalArr.some(Boolean)&&!legalArr[selectedPiece]){
      selectedPiece=legalArr.findIndex(Boolean);
    }
  }
  const anyLegal=legalArr.some(Boolean);

  // 규칙 표시줄
  const bar=document.getElementById("rulesBar");
  const parts=[];
  const actRules=RULE_TYPES.filter(r=>cfg.rules[r.key]).map(r=>`${r.label} ${r.name}`);
  if(actRules.length)parts.push("✨ 특별 룰: "+actRules.join(" · "));
  if(limit)parts.push(`이동당 아이템 ${limit}장까지`);
  if(cfg.houseRules)parts.push("📝 "+escapeHtml(cfg.houseRules));
  bar.innerHTML=parts.join("<br>");
  bar.style.display=parts.length?"block":"none";

  document.getElementById("status").innerHTML=players.map((p,i)=>{
    const done=p.pieces.filter(x=>x.done).length;
    const goal=cfg.goal||p.pieces.length;
    const itemText=enabledItems.map(t=>`${t.label} ${p.items[t.key]}`).join(" · ");
    return `<div class="player ${i===current?"active":""}">
      <div class="name">${p.isBot?"🤖 ":""}${escapeHtml(p.name)}${p.id===clientId?" · 나":""}</div>
      <div class="meta">통과 ${done}/${goal}${itemText?"<br>"+itemText:""}</div>
    </div>`;
  }).join("");

  document.getElementById("turnName").textContent=players[current]?.name||"-";
  document.getElementById("drawCard").textContent=drawn?.name||"?";
  document.getElementById("centerText").innerHTML=`FORMWHEEL<br>🎹<br><span style="font-size:.6em;color:#6b7280">${cfg.octaves}옥타브 · ${TR}칸</span>`;

  const canAct=isMyTurn&&!roomData.winner&&!pd;

  // 아이템 카드
  const itemRow=document.getElementById("itemRow");
  if(!enabledItems.length){
    itemRow.innerHTML=`<div class="itemInfo" style="grid-column:1/-1">이번 게임에서는 아이템을 사용하지 않습니다.</div>`;
  }else{
    const limitReached=limit>0&&queue.length>=limit;
    itemRow.innerHTML=enabledItems.map(t=>{
      const have=me?.items[t.key]||0;
      if(t.key==="shield"){
        return `<div class="itemBtn passive">${t.label} ${t.name} × ${have}</div>`;
      }
      const base=!(canAct&&drawn!==null&&have>0);
      if(t.key==="reroll"){
        return `<button class="itemBtn" onclick="useReroll()" ${base?"disabled":""}>${t.label} ${t.name} × ${have}</button>`;
      }
      const type=t.key==="sharp"?"#":t.key==="flat"?"b":"again";
      const used=queue.filter(x=>x===type).length;
      const dis=base||(limitReached&&!used);
      return `<button class="itemBtn ${used?"selected":""}" onclick="toggleItem('${type}')" ${dis?"disabled":""}>${t.label} ${t.name} × ${have}${used?` (사용 ${used})`:""}</button>`;
    }).join("");
  }

  // 말 선택
  const row=document.getElementById("pieceRow");
  if(me){
    row.innerHTML=me.pieces.map((p,i)=>{
      const blocked=!!drawn&&!p.done&&!legalArr[i];
      const text=p.done?"✓ 통과":blocked?`말 ${i+1} · 🚫 도착 불가`:`말 ${i+1} · ${p.pos}/${TR}`;
      const dis=!isMyTurn||p.done||blocked||!!pd;
      return `<button class="pieceBtn ${i===selectedPiece&&!p.done?"active":""} ${p.done?"done":""}" onclick="selectPiece(${i})" ${dis?"disabled":""}>${text}</button>`;
    }).join("");
  }else{
    row.innerHTML="";
  }

  document.getElementById("drawBtn").disabled=!(canAct&&drawn===null);
  const moveBtn=document.getElementById("moveBtn");
  moveBtn.disabled=!(canAct&&drawn!==null);
  moveBtn.textContent=(canAct&&drawn!==null&&!anyLegal)?"⏭ 움직일 수 있는 말이 없음 · 차례 넘기기":"🎵 선택한 말 이동하기";

  // 방어 카드 선택 창
  const sm=document.getElementById("shieldModal");
  const v=pd&&pd.victims[0];
  if(pd&&v&&v.p===meIndex&&me){
    const atk=players[pd.by]?.name||"상대";
    document.getElementById("shieldText").textContent=`${atk}이(가) 내 말 ${v.i+1}과 충돌했습니다! 방어 카드(보유 ${me.items.shield}장)를 사용할까요?`;
    sm.style.display="flex";
  }else{
    sm.style.display="none";
  }

  const notice=document.getElementById("notice");
  if(roomData.winner)notice.textContent="게임 종료";
  else if(pd&&v)notice.textContent=`⏳ ${players[v.p]?.name||"상대"}이(가) 방어 카드 사용 여부를 정하고 있습니다...`;
  else if(meIndex<0)notice.textContent="관전 중입니다.";
  else if(!isMyTurn)notice.textContent=players[current]?.isBot?`🤖 ${players[current].name}이(가) 생각 중입니다...`:`${players[current]?.name||"상대"}의 차례입니다.`;
  else if(drawn===null)notice.textContent="계이름 카드를 뽑아주세요.";
  else if(!anyLegal)notice.textContent=`${drawn.name}에 정확히 도착할 수 있는 말이 없습니다. 차례를 넘겨주세요.`;
  else notice.textContent=`${drawn.name}에 도착하도록 이동합니다. 필요하면 아이템을 사용하세요.`;

  renderTokens();
  renderLogs();
  highlightTarget();
  if(mode==="tutorial")renderTutorialGuide();
}

function renderLogs(){
  const el=document.getElementById("log");
  el.innerHTML=roomData.logs.slice(-80).map(x=>`<div>• ${escapeHtml(x)}</div>`).join("");
  el.scrollTop=el.scrollHeight;
}

function buildBoard(){
  const TR=trackLen();
  const board=document.getElementById("board");
  board.innerHTML="";
  board.classList.toggle("dense",TR>24);
  board.style.setProperty("--cell",Math.min(9,235/TR).toFixed(2));
  const SHARPS=[1,3,6,8,10];
  for(let i=0;i<TR;i++){
    const pc=i%12;
    const a=(i/TR)*Math.PI*2-Math.PI/2;
    const r=42;
    const x=50+Math.cos(a)*r;
    const y=50+Math.sin(a)*r;
    const d=document.createElement("div");
    d.className="key"+(pc===0?" do":"")+(SHARPS.includes(pc)?" sharp":"");
    d.id="key"+i;
    d.style.left=x+"%";
    d.style.top=y+"%";
    let extra="";
    if(i===0)extra="<small>START</small>";
    else if(pc===0)extra=`<small>${i/12+1}옥</small>`;
    d.innerHTML=`${SEMI_NAMES[pc]}${extra}`;
    board.appendChild(d);
  }
  boardTrack=TR;
}

function renderTokens(){
  const TR=trackLen();
  const board=document.getElementById("board");
  board.querySelectorAll(".token-stack").forEach(x=>x.remove());
  roomData.players.forEach((p,pi)=>{
    p.pieces.forEach((piece,idx)=>{
      if(piece.done)return;
      const cell=Math.min(Math.max(piece.pos,0),TR-1);
      const a=(cell/TR)*Math.PI*2-Math.PI/2;
      const r=42;
      const x=50+Math.cos(a)*r;
      const y=50+Math.sin(a)*r;
      let stack=board.querySelector(`.stack-${cell}`);
      if(!stack){
        stack=document.createElement("div");
        stack.className=`token-stack stack-${cell}`;
        stack.style.left=x+"%";
        stack.style.top=y+"%";
        board.appendChild(stack);
      }
      const t=document.createElement("div");
      t.className=`token ${COLORS[pi]}`;
      t.title=`${p.name} 말 ${idx+1}`;
      t.textContent=idx+1;
      if(p.id===clientId){
        t.setAttribute('role','button');t.tabIndex=0;t.setAttribute('aria-label',`${p.name} 말 ${idx+1} 선택`);
        t.onclick=()=>selectPiece(idx);
        t.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectPiece(idx);}};
      }
      stack.appendChild(t);
    });
  });
}

function targetSemi(){
  const drawn=roomData?.drawn;
  if(!drawn)return null;
  let s=drawn.semi;
  for(const item of roomData.itemQueue){
    if(item==="#")s+=1;
    else if(item==="b")s-=1;
  }
  return ((s%12)+12)%12;
}

function nextDestination(pos,target){
  let delta=(target-(pos%12)+12)%12;
  if(delta===0)delta=12;
  return pos+delta;
}

function highlightTarget(){
  document.querySelectorAll(".key").forEach(k=>k.classList.remove("target","soft"));
  const t=targetSemi();
  if(t===null)return;
  const TR=trackLen();
  for(let i=0;i<TR;i++){
    if(i%12===t)document.getElementById("key"+i)?.classList.add("soft");
  }
  const mi=myIndex();
  if(mi>=0&&mi===roomData.current&&!roomData.pending){
    const piece=roomData.players[mi].pieces[selectedPiece];
    if(piece&&!piece.done){
      const dest=nextDestination(piece.pos,t);
      if(!(roomData.settings.rules.exactFinish&&dest>TR)){
        document.getElementById("key"+(dest>=TR?0:dest))?.classList.add("target");
      }
    }
  }
}

/* ---------- 게임 동작 ---------- */

/* 실제 이동 처리 (사람/AI 공통 로직) */
function performMove(current,me,wantedPiece,queue){
  const cfg=current.settings;
  const TR=12*cfg.octaves;
  const p=current.players[me];

  const needSharp=queue.filter(x=>x==="#").length;
  const needFlat=queue.filter(x=>x==="b").length;
  const useAgain=queue.includes("again");
  if(needSharp>p.items.sharp||needFlat>p.items.flat||(useAgain&&p.items.again<1))return;
  if(cfg.itemLimit>0&&queue.length>cfg.itemLimit)return;

  let target=current.drawn.semi;
  for(const item of queue){
    if(item==="#")target+=1;
    else if(item==="b")target-=1;
  }
  target=((target%12)+12)%12;

  const dests=p.pieces.map(pc=>pc.done?null:nextDestination(pc.pos,target));
  const legal=i=>dests[i]!==null&&(!cfg.rules.exactFinish||dests[i]<=TR);

  let idx=wantedPiece;
  if(!p.pieces[idx]||p.pieces[idx].done)idx=p.pieces.findIndex(x=>!x.done);
  if(idx<0)return;

  if(!legal(idx)){
    if(dests.some((d,i)=>legal(i)))return; // 다른 말은 움직일 수 있음 → 그 말을 고르게 함
    // 움직일 수 있는 말이 없으면 차례 넘김 (아이템은 소모하지 않음)
    current.logs.push(`⏭ ${p.name}은(는) ${current.drawn.name} 카드로 움직일 수 있는 말이 없어 차례를 넘깁니다.`);
    p.lastSemi=current.drawn.semi;
    current.drawn=null;
    current.itemQueue=[];
    advanceTurn(current);
    return current;
  }

  const piece=p.pieces[idx];
  const dest=dests[idx];
  const passedDo=Math.floor(dest/12)>Math.floor(piece.pos/12);

  // 도를 지나면 보상 아이템
  if(passedDo){
    const reward=cfg.passReward*(cfg.rules.doublePass?2:1);
    grantItems(current,p,reward,"도를 지나");
  }

  piece.pos=dest;

  // 사용한 아이템 소모
  p.items.sharp=Math.max(0,p.items.sharp-needSharp);
  p.items.flat=Math.max(0,p.items.flat-needFlat);
  if(useAgain)p.items.again=Math.max(0,p.items.again-1);

  // 특별 룰: 반음 칸 보너스
  if(cfg.rules.semitoneBonus&&dest<TR&&SHARP_PCS.includes(dest%12)){
    grantItems(current,p,1,"반음 칸에 도착해");
  }

  // 도에 정확히 착지하면 보너스
  if(cfg.rules.doLandingBonus&&dest<TR&&dest%12===0){
    grantItems(current,p,1,"도에 착지해");
  }

  // 한 번 더 (아이템 또는 특별 룰)
  let extra=useAgain;
  if(cfg.rules.sharpAgain&&dest<TR&&SHARP_PCS.includes(dest%12)){
    extra=true;
    current.logs.push(`⚡ ${p.name}이(가) 반음 칸에 도착해 한 번 더 진행합니다!`);
  }
  if(cfg.rules.sameNoteAgain&&p.lastSemi===current.drawn.semi){
    extra=true;
    current.logs.push(`🔁 ${p.name}이(가) 같은 음을 연속으로 뽑았습니다!`);
  }
  p.lastSemi=current.drawn.semi;

  // 충돌
  const pendingVictims=[];
  if(cfg.collisionBack>0&&piece.pos<TR&&!(cfg.rules.safeDo&&piece.pos%12===0)){
    current.players.forEach((op,oi)=>{
      if(oi===me)return;
      op.pieces.forEach((other,oj)=>{
        if(other.done||other.pos!==piece.pos)return;
        if(cfg.itemsOn.shield&&op.items.shield>0){
          if(cfg.shieldMode==="auto"||op.isBot){
            op.items.shield-=1;
            current.logs.push(`🛡 ${op.name}의 말 ${oj+1}이(가) 방어 카드로 ${p.name}의 충돌을 막았습니다!`);
          }else{
            pendingVictims.push({p:oi,i:oj});
          }
          return;
        }
        knockback(current,me,oi,oj);
        if(cfg.rules.collisionSteal){
          const stealable=ITEM_TYPES.filter(t=>(op.items[t.key]||0)>0);
          if(stealable.length){
            const stolen=stealable[Math.floor(Math.random()*stealable.length)];
            op.items[stolen.key]-=1;
            p.items[stolen.key]+=1;
            current.logs.push(`🧲 ${p.name}이(가) ${op.name}에게서 ${stolen.label} ${stolen.name} 1장을 빼앗았습니다!`);
          }
        }
      });
    });
  }

  // 통과
  if(piece.pos>=TR){
    piece.done=true;
    piece.pos=TR;
    current.logs.push(`🏁 ${p.name}의 말 ${idx+1}이(가) 통과했습니다!`);
    const doneCount=p.pieces.filter(x=>x.done).length;
    const goal=cfg.goal||p.pieces.length;
    if(doneCount>=goal){
      current.winner=p.name;
      current.phase="finished";
      current.logs.push(`🎉 ${p.name}이(가) 말 ${goal}개를 통과시켜 승리했습니다!`);
      current.drawn=null;
      current.itemQueue=[];
      return current;
    }
  }

  if(queue.length)current.logs.push(`${queue.length}개의 아이템을 사용했습니다.`);

  current.drawn=null;
  current.itemQueue=[];

  // 방어 카드를 쓸지 상대가 정할 때까지 기다림 (사람 플레이어만 해당)
  if(pendingVictims.length){
    current.pending={victims:pendingVictims,by:me,extra:!!extra,at:Date.now()};
    current.logs.push(`⚔️ ${p.name}이(가) 상대 말과 충돌! 방어 카드를 쓸지 기다립니다...`);
    return current;
  }

  if(extra){
    current.logs.push(`⏭ ${p.name}이(가) 한 번 더 진행합니다!`);
  }else{
    advanceTurn(current);
  }
  return current;
}

async function drawNote(){
  if(!roomData)return;
  const me=myIndex();
  if(me<0||me!==roomData.current||roomData.drawn)return;
  try{
    await applyTx(current=>{
      if(current.current!==me||current.drawn||current.winner||current.pending)return;
      const card=drawCard(current.settings);
      current.drawn=card;
      current.itemQueue=[];
      current.logs.push(`${current.players[me].name} → ${card.name} 카드`);
      return current;
    });
  }catch(e){
    console.error(e);
    alert(explainError(e));
  }
}

async function useReroll(){
  if(!roomData?.drawn)return;
  const me=myIndex();
  if(me<0||me!==roomData.current)return;
  try{
    await applyTx(current=>{
      if(current.current!==me||!current.drawn||current.winner||current.pending)return;
      if(!current.settings.itemsOn.reroll)return;
      const p=current.players[me];
      if(!(p.items.reroll>0))return;
      p.items.reroll-=1;
      const card=drawCard(current.settings);
      current.drawn=card;
      current.itemQueue=[];
      current.logs.push(`🎲 ${p.name}이(가) 다시 뽑기를 사용했습니다 → ${card.name} 카드`);
      return current;
    });
  }catch(e){
    console.error(e);
    alert(explainError(e));
  }
}

async function toggleItem(type){
  if(!roomData?.drawn||roomData.pending)return;
  const me=myIndex();
  if(me<0||me!==roomData.current)return;
  const key=QUEUE_ITEM[type];
  if(!key)return;
  try{
    await applyTx(current=>{
      if(current.current!==me||!current.drawn||current.pending)return;
      if(!current.settings.itemsOn[key])return;
      const have=current.players[me].items[key]||0;
      if(have<=0)return;
      const cap=type==="again"?1:have;
      const used=current.itemQueue.filter(x=>x===type).length;
      const limit=current.settings.itemLimit;
      if(used>=cap){
        current.itemQueue=current.itemQueue.filter(x=>x!==type);
      }else{
        if(limit>0&&current.itemQueue.length>=limit)return;
        if(current.itemQueue.length>=72)return;
        current.itemQueue.push(type);
      }
      return current;
    });
  }catch(e){
    console.error(e);
    alert(explainError(e));
  }
}

function selectPiece(i){
  if(!roomData)return;
  const me=myIndex();
  if(me<0||me!==roomData.current)return;
  if(roomData.players[me].pieces[i]?.done)return;
  selectedPiece=i;
  updateUI();
}

async function moveSelected(){
  if(busy||!roomData?.drawn||roomData.pending)return;
  const me=myIndex();
  if(me<0||me!==roomData.current)return;
  const wantedPiece=selectedPiece;
  busy=true;
  try{
    await applyTx(current=>{
      if(current.current!==me||!current.drawn||current.winner||current.pending)return;
      const queue=current.itemQueue.slice();
      return performMove(current,me,wantedPiece,queue);
    });
  }catch(e){
    console.error(e);
    alert(explainError(e));
  }finally{
    busy=false;
  }
}

/* 방어 카드 사용 여부 응답 (force=true: 상대가 응답이 없을 때 공격자가 20초 뒤 자동 진행) */
async function respondShield(use,force){
  if(!roomData?.pending)return;
  const me=myIndex();
  const stamp=roomData.pending.at;
  try{
    await applyTx(current=>{
      const pd=current.pending;
      if(!pd||pd.at!==stamp)return;
      const v=pd.victims[0];
      if(!v)return;
      if(force){
        if(me<0||Date.now()-pd.at<20000)return;
      }else if(v.p!==me){
        return;
      }
      const op=current.players[v.p];
      pd.victims.shift();
      if(!force&&use&&op.items.shield>0){
        op.items.shield-=1;
        current.logs.push(`🛡 ${op.name}의 말 ${v.i+1}이(가) 방어 카드로 ${current.players[pd.by].name}의 충돌을 막았습니다!`);
      }else{
        knockback(current,pd.by,v.p,v.i);
        if(current.settings.rules.collisionSteal){
          const attacker=current.players[pd.by];
          const stealable=ITEM_TYPES.filter(t=>(op.items[t.key]||0)>0);
          if(stealable.length){
            const stolen=stealable[Math.floor(Math.random()*stealable.length)];
            op.items[stolen.key]-=1;
            attacker.items[stolen.key]+=1;
            current.logs.push(`🧲 ${attacker.name}이(가) ${op.name}에게서 ${stolen.label} ${stolen.name} 1장을 빼앗았습니다!`);
          }
        }
      }
      // 방어 카드가 없는 다음 피해자는 바로 처리
      while(pd.victims.length){
        const nv=pd.victims[0];
        if(current.players[nv.p].items.shield>0)break;
        knockback(current,pd.by,nv.p,nv.i);
        pd.victims.shift();
      }
      if(pd.victims.length){
        pd.at=Date.now();
        current.pending=pd;
        return current;
      }
      current.pending=null;
      if(pd.extra)current.logs.push(`⏭ ${current.players[pd.by].name}이(가) 한 번 더 진행합니다!`);
      else advanceTurn(current);
      return current;
    });
  }catch(e){
    console.error(e);
    alert(explainError(e));
  }
}
window.respondShield=respondShield;

// 방어 결정 대기 시간 표시 + 응답이 없으면 공격자 쪽에서 자동 진행
let forcing=false;
setInterval(()=>{
  const pd=roomData?.pending;
  if(!pd)return;
  const left=Math.max(0,20-Math.floor((Date.now()-pd.at)/1000));
  const el=document.getElementById("shieldTimer");
  if(el)el.textContent=`${left}초 안에 정하지 않으면 사용하지 않은 것으로 처리됩니다.`;
  if(left===0&&myIndex()>=0&&!forcing){
    forcing=true;
    respondShield(false,true).finally(()=>{forcing=false;});
  }
},1000);

function showWinner(name){
  if(mode==="solo"&&roomData&&name===myName){
    const diff=roomData.soloDifficulty;
    if(diff==="hard"&&!isExtremeUnlocked()){
      localStorage.setItem("formwheel_piano_extreme_unlocked","1");
      document.getElementById("winTitle").textContent="🔥 어려움 클리어!";
      document.getElementById("winText").textContent="축하합니다! 솔로 모드의 익스트림 봇이 해금되었습니다.";
      document.getElementById("modal").style.display="flex";
      return;
    }
    if(diff==="extreme"){
      document.getElementById("winTitle").textContent="👑 익스트림 격파!";
      document.getElementById("winText").textContent="최고 난이도의 봇까지 이겼습니다!";
      document.getElementById("modal").style.display="flex";
      return;
    }
  }
  document.getElementById("winTitle").textContent="🎉 승리!";
  document.getElementById("winText").textContent=`${name}이(가) 승리했습니다!`;
  document.getElementById("modal").style.display="flex";
}

const params=new URLSearchParams(location.search);
const autoCode=params.get("room");
if(autoCode)document.getElementById("joinCode").value=autoCode;

let tutorialStep=-1;
const tutorialLessons=[
  ['실제 피아노 판', '실전과 같은 원형 피아노 판이에요. 빨간색 1번이 내 말입니다. 판 위의 내 말이나 아래 말 선택 버튼을 눌러보세요. 각 단계는 새 연습 상황으로 시작해요.', '#board'],
  ['계이름 카드', '계이름 카드 뽑기를 누르세요. 이번 연습에서는 파 카드가 나와요. 판에서 다음 파 칸이 강조되는 것을 확인하세요.', '#drawBtn'],
  ['샤프와 플랫', '파 카드를 준비했어요. 아이템 카드의 #을 누르면 목적지가 파♯로, ♭를 누르면 미로 바뀌어요. 다시 누르면 선택을 해제해요. 판의 강조된 목적지를 비교해보세요.', '#itemRow'],
  ['내 말 이동', '파 카드에 #을 선택해 두었어요. 판의 빨간 말이나 말 선택 버튼을 누르고 선택한 말 이동하기를 눌러 파♯로 이동해보세요.', '#moveBtn'],
  ['상대 말과 충돌', '파 칸에 파란 상대 말이 있어요. 파 카드로 내 말을 이동하면 상대 말이 뒤로 밀려납니다. 판과 진행 기록에서 결과를 확인하세요.', '#key5'],
  ['한 바퀴 완주', '내 말을 마지막 시 칸에 놓았어요. 도 카드를 뽑고 이동해 시작 칸을 통과해보세요. 도를 지나 아이템을 얻고, 설정된 개수만큼 말을 통과시키면 승리해요. 이번 연습은 말 1개 통과가 목표입니다.', '#drawBtn']
];
function openTutorial(){
  if(roomData&&mode!=='tutorial'){alert('진행 중인 방이나 솔로 게임을 나간 뒤 튜토리얼을 열어주세요.');return;}
  document.body.classList.add('tutorialMode');
  mode='tutorial';roomRef=null;roomCode='TUTORIAL';myName='나 · 연습';tutorialStep=0;loadTutorialStep();
  document.getElementById('tutorialBar').scrollIntoView({block:'start',behavior:'smooth'});
}
function loadTutorialStep(){
  const cfg=normalizeSettings({pieces:1,goal:1,octaves:2,collisionBack:1,passReward:1,itemsOn:{sharp:true,flat:true,reroll:false,shield:false,again:false},itemsStart:{sharp:1,flat:1}});
  const human=makePlayer('나 · 연습'),other=makePlayer('상대 · 연습');other.id='tutorial-opponent';
  human.pieces=[{pos:0,done:false}];other.pieces=[{pos:12,done:false}];human.items={...zeroItems(),sharp:1,flat:1};
  roomData=normalize({...initialState([human,other]),settings:cfg,phase:'playing',logs:['🎓 실제 판으로 연습합니다. 다음을 누르면 새 연습 상황으로 바뀝니다.']});
  selectedPiece=0;busy=false;
  if(tutorialStep>=2&&tutorialStep<=4)roomData.drawn={name:'파',semi:5};
  if(tutorialStep===3)roomData.itemQueue=['#'];
  if(tutorialStep===4)roomData.players[1].pieces[0].pos=5;
  if(tutorialStep===5)roomData.players[0].pieces[0].pos=23;
  buildBoard();renderLocal();
}
function renderTutorialGuide(){
  if(mode!=='tutorial'||tutorialStep<0)return;
  const lesson=tutorialLessons[tutorialStep];
  document.getElementById('tutorialBar').hidden=false;
  document.getElementById('tutorialTitle').textContent=(tutorialStep+1)+' / '+tutorialLessons.length+' · '+lesson[0];
  document.getElementById('tutorialText').textContent=lesson[1];
  document.getElementById('tutorialBack').disabled=tutorialStep===0;
  document.getElementById('tutorialNext').textContent=tutorialStep===tutorialLessons.length-1?'완료':'다음';
  const me=roomData.players[0],piece=me.pieces[selectedPiece];
  let status=roomData.winner?'🏁 통과 성공! 도를 지나 받은 아이템과 진행 기록을 확인하고 완료를 누르세요.':roomData.drawn?'🎴 '+roomData.drawn.name+' 카드 · 목적지 '+SEMI_NAMES[targetSemi()]+' · 내 말 '+piece.pos+'/24':'실제 게임 버튼으로 연습해보세요.';
  if(tutorialStep===3&&piece.pos===6)status='✅ 파♯ 칸으로 이동했어요! 샤프 카드 1장이 사용됐어요.';
  if(tutorialStep===4&&piece.pos===5)status='⚔️ 파 칸에 도착하고 상대 말이 시작 칸으로 밀려났어요!';
  document.getElementById('tutorialStatus').textContent=status;
  document.querySelectorAll('.tutorialTarget').forEach(el=>el.classList.remove('tutorialTarget'));
  document.querySelector(lesson[2])?.classList.add('tutorialTarget');
}
function endTutorial(){
  if(mode!=='tutorial')return;
  document.body.classList.remove('tutorialMode');
  tutorialStep=-1;roomData=null;roomCode='';roomRef=null;selectedPiece=0;busy=false;boardTrack=0;mode='online';
  document.getElementById('tutorialBar').hidden=true;
  document.querySelectorAll('.tutorialTarget').forEach(el=>el.classList.remove('tutorialTarget'));
  document.getElementById('game').style.display='none';document.getElementById('setup').style.display='block';
  document.getElementById('lobby').style.display='none';document.getElementById('roomMenu').style.display='block';
  document.getElementById('shieldModal').style.display='none';
}
window.openTutorial=openTutorial;window.endTutorial=endTutorial;
document.getElementById('tutorialBack').onclick=()=>{if(mode==='tutorial'&&tutorialStep>0){tutorialStep--;loadTutorialStep();}};
document.getElementById('tutorialNext').onclick=()=>{if(mode!=='tutorial')return;if(tutorialStep===tutorialLessons.length-1)endTutorial();else{tutorialStep++;loadTutorialStep();}};
document.getElementById('tutorialEnd').onclick=endTutorial;
document.addEventListener('keydown',event=>{if(mode==='tutorial'&&event.key==='Escape')endTutorial();});
