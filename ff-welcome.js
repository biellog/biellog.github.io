
// Redirect old hash-based auth links to animated auth
(function(){
  var h = (location.hash || '').toLowerCase();
  if(['#cadastro','#criar','#signup','#register','#cadastrar'].indexOf(h) >= 0){
    location.replace('app.html#criar');
    return;
  }
  if(['#entrar','#login','#signin','#logar'].indexOf(h) >= 0){
    location.replace('app.html#entrar');
    return;
  }
})();
(function(){
  try {
    var flag = sessionStorage.getItem('ff_just_logged_in');
    if (!flag) return;
    sessionStorage.removeItem('ff_just_logged_in');
    var overlay = document.getElementById('ff-welcome-overlay');
    var closeBtn = document.getElementById('ff-welcome-close');
    var downloadBtn = document.getElementById('ff-welcome-download');
    var deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', function(e){ deferredPrompt = e; });
    function close(){ overlay.classList.remove('ff-show'); setTimeout(function(){ overlay.style.display='none'; }, 350); }
    downloadBtn.addEventListener('click', function(e){
      if (deferredPrompt) { e.preventDefault(); deferredPrompt.prompt(); deferredPrompt.userChoice.finally(close); return; }
      // fallback: trigger actual APK download
      e.preventDefault();
      var a = document.createElement('a');
      a.href = 'FinanceFlow.apk';
      a.download = 'FinanceFlow.apk';
      document.body.appendChild(a);
      a.click();
      a.remove();
      downloadBtn.textContent = 'Download iniciado';
      setTimeout(close, 900);
    });
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function(e){ if(e.target === overlay) close(); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && overlay.style.display !== 'none') close(); });
    overlay.style.display = 'grid';
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ overlay.classList.add('ff-show'); }); });
  } catch(e) {}
})();

// Redirect to animated auth on logout
(function(){
  function hook(){
    var sb = window.sb;
    if(!sb || !sb.auth || !sb.auth.onAuthStateChange) return false;
    if(window.__ffLogoutHooked) return true;
    window.__ffLogoutHooked = true;
    sb.auth.onAuthStateChange(function(event){
      if(event === 'SIGNED_OUT'){
        try { sessionStorage.removeItem('ff_just_logged_in'); } catch(e){}
        window.location.href = 'app.html#entrar';
      }
    });
    return true;
  }
  if(!hook()){
    var tries = 0;
    var iv = setInterval(function(){
      tries++;
      if(hook() || tries > 80) clearInterval(iv);
    }, 250);
  }
})();
