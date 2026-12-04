(function(){
  'use strict';
  // Subtle metric count-up when dashboard cards appear
  var seen = new WeakSet();
  function parseBRL(txt){
    var clean = (txt||'').replace(/[^\d,.-]/g,'').replace(/\./g,'').replace(',', '.');
    var n = parseFloat(clean);
    return isFinite(n) ? n : null;
  }
  function fmtBRL(n){
    try { return n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}); }
    catch(e){ return 'R$ ' + n.toFixed(2); }
  }
  function animateValue(el, target){
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (document.documentElement.classList.contains('ff-reduce-motion')) return;
    var start = 0, dur = 700, t0 = null;
    var prefix = (el.textContent||'').trim().startsWith('-') ? -1 : 1;
    var abs = Math.abs(target);
    function step(ts){
      if(!t0) t0 = ts;
      var p = Math.min(1, (ts-t0)/dur);
      var e = 1 - Math.pow(1-p, 3);
      var val = start + (abs - start) * e;
      el.textContent = (prefix < 0 ? '-' : '') + fmtBRL(val);
      if(p < 1) requestAnimationFrame(step);
      else el.textContent = (prefix < 0 ? '-' : '') + fmtBRL(abs);
    }
    requestAnimationFrame(step);
  }
  function scan(){
    var cards = document.querySelectorAll('section.grid.grid-cols-2.lg\\:grid-cols-4 .text-xl, section.grid.grid-cols-2.lg\\:grid-cols-4 .text-2xl');
    cards.forEach(function(el){
      if(seen.has(el)) return;
      var txt = (el.textContent||'').trim();
      if(!/R\$/.test(txt)) return;
      var n = parseBRL(txt);
      if(n === null) return;
      seen.add(el);
      animateValue(el, n);
    });
  }
  var mo = new MutationObserver(function(){ scan(); });
  function start(){
    if(!document.body) return;
    scan();
    mo.observe(document.body, {childList:true, subtree:true});
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
