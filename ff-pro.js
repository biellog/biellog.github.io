(function(){
  'use strict';
  var PRO_KEY = 'ff_pro_status';
  var SUPABASE_URL = 'https://tpzjajvkrrchynardlip.supabase.co';
  var ANON_KEY = 'sb_publishable_Cya_6cefsxCc7bZ5xS6UNQ_fpiI5mD5';

  function setPro(v){
    try{ localStorage.setItem(PRO_KEY, JSON.stringify({pro:!!v, t:Date.now()})); }catch(e){}
    document.documentElement.classList.toggle('ff-pro', !!v);
    window.FF_PRO = !!v;
    // also mirror in ff_plano for app compatibility
    try{ localStorage.setItem('ff_plano', JSON.stringify(!!v ? 'pro' : 'gratis')); }catch(e){}
  }
  function getPro(){
    try{ var d=JSON.parse(localStorage.getItem(PRO_KEY)||'null'); return !!(d && d.pro); }catch(e){ return false; }
  }
  setPro(getPro());

  function getToken(){
    try{
      for(var i=0;i<localStorage.length;i++){
        var k = localStorage.key(i);
        if(/^sb-.*-auth-token$/.test(k)){
          var d = JSON.parse(localStorage.getItem(k)||'null');
          if(d && d.access_token) return d.access_token;
        }
      }
    }catch(e){}
    try{ var s = JSON.parse(localStorage.getItem('ff_sessao')||'null'); if(s && s.access_token) return s.access_token; }catch(e){}
    return null;
  }
  function getEmail(){
    try{
      for(var i=0;i<localStorage.length;i++){
        var k = localStorage.key(i);
        if(/^sb-.*-auth-token$/.test(k)){
          var d = JSON.parse(localStorage.getItem(k)||'null');
          if(d && d.user && d.user.email) return String(d.user.email).toLowerCase();
        }
      }
    }catch(e){}
    try{ var s = JSON.parse(localStorage.getItem('ff_sessao')||'null'); if(s && s.user && s.user.email) return String(s.user.email).toLowerCase(); }catch(e){}
    return null;
  }

  async function checkRemote(){
    var token = getToken();
    var email = getEmail();
    if(!token || !email){ setPro(false); return false; }
    var headers = {
      'apikey': ANON_KEY,
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/json'
    };
    try{
      // compras aprovadas por email
      var url1 = SUPABASE_URL + '/rest/v1/compras?select=pedido,status&status=eq.aprovada&email=ilike.' + encodeURIComponent(email) + '&limit=1';
      var r1 = await fetch(url1, {headers: headers});
      if(r1.ok){
        var d1 = await r1.json().catch(function(){return[];});
        if(Array.isArray(d1) && d1.length){ setPro(true); return true; }
      }
      // ativacoes by user id
      var userId = null;
      try{
        for(var i=0;i<localStorage.length;i++){
          var k = localStorage.key(i);
          if(/^sb-.*-auth-token$/.test(k)){
            var dd = JSON.parse(localStorage.getItem(k)||'null');
            if(dd && dd.user && dd.user.id) { userId = dd.user.id; break; }
          }
        }
      }catch(e){}
      if(!userId){
        try{ var ss = JSON.parse(localStorage.getItem('ff_sessao')||'null'); if(ss && ss.user && ss.user.id) userId = ss.user.id; }catch(e){}
      }
      if(userId){
        var url2 = SUPABASE_URL + '/rest/v1/ativacoes?select=usuario_id&usuario_id=eq.' + encodeURIComponent(userId) + '&limit=1';
        var r2 = await fetch(url2, {headers: headers});
        if(r2.ok){
          var d2 = await r2.json().catch(function(){return[];});
          if(Array.isArray(d2) && d2.length){ setPro(true); return true; }
        }
      }
      setPro(false);
      return false;
    }catch(e){
      return getPro();
    }
  }

  // periodic check + on focus
  checkRemote();
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState==='visible') checkRemote(); });
  setInterval(checkRemote, 60000);
  window.FF_checkPro = checkRemote;
})();
