window.__fwBooted=false;
setTimeout(function(){
  if(!window.__fwBooted){
    var el=document.getElementById("error");
    if(el){
      el.textContent="Firebase 라이브러리를 불러오지 못했습니다.\n인터넷 연결 또는 광고/보안 차단 프로그램을 확인한 뒤 새로고침해주세요.";
      el.style.display="block";
    }
  }
},5000);

/* 온라인 방 만들기·참가 전에 Firebase 익명 로그인 */
document.addEventListener("DOMContentLoaded",function(){
  var v="https://www.gstatic.com/firebasejs/12.1.0/";
  var ready=Promise.all([import(v+"firebase-app.js"),import(v+"firebase-auth.js")]).then(function(m){
    var auth=m[1].getAuth(m[0].getApp());
    return auth.authStateReady().then(function(){
      return auth.currentUser||m[1].signInAnonymously(auth);
    });
  }).catch(function(e){console.warn("익명 로그인 실패",e);});
  var limit=new Promise(function(done){setTimeout(done,6000);});
  ["createRoom","joinRoom"].forEach(function(name){
    var original=window[name];
    if(typeof original!=="function")return;
    window[name]=function(){
      return Promise.race([ready,limit]).then(function(){return original();});
    };
  });
});
