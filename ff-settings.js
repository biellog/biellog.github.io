(function () {
  'use strict';
  var KEY = 'ff_ui_prefs';
  var defaults = { theme: 'system', reduceMotion: false, density: 'comfortable', accent: 'blue' };
  function load() { try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, defaults); } }
  function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }
  function apply(p) {
    var root = document.documentElement;
    var dark = p.theme === 'dark' || (p.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', !!dark);
    root.dataset.ffDensity = p.density || 'comfortable';
    root.dataset.ffAccent = p.accent || 'blue';
    root.classList.toggle('ff-reduce-motion', !!p.reduceMotion);
    if (p.reduceMotion) root.style.setProperty('scroll-behavior', 'auto');
    else root.style.removeProperty('scroll-behavior');
  }

  var prefs = load();
  var rm=document.createElement('style');rm.id='ff-reduce-motion-style';rm.textContent='.ff-reduce-motion *, .ff-reduce-motion *::before, .ff-reduce-motion *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}';document.head.appendChild(rm);
  apply(prefs);

  function ensureUI() {
    if (document.getElementById('ff-settings-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'ff-settings-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Abrir configurações de aparência');
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .3 1.7 1.7 0 0 0-.82 1.46V21a2 2 0 0 1-4 0v-.09a1.7 1.7 0 0 0-.67-1.31 1.7 1.7 0 0 0-1-.3 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.3-1 1.7 1.7 0 0 0-1.46-.82H2.75a2 2 0 0 1 0-4h.09a1.7 1.7 0 0 0 1.31-.67 1.7 1.7 0 0 0 .3-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 8.6 4.6a1.7 1.7 0 0 0 1-.3 1.7 1.7 0 0 0 .82-1.46V2.75a2 2 0 0 1 4 0v.09a1.7 1.7 0 0 0 .67 1.31 1.7 1.7 0 0 0 1 .3 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 8.6a1.7 1.7 0 0 0 .3 1 1.7 1.7 0 0 0 1.46.82h.09a2 2 0 0 1 0 4h-.09a1.7 1.7 0 0 0-1.31.67 1.7 1.7 0 0 0-.3 1z"/></svg>';
    function styleBtn(){var dark=document.documentElement.classList.contains('dark');btn.style.cssText='position:fixed;right:16px;bottom:16px;z-index:99990;width:48px;height:48px;border-radius:14px;border:1px solid '+(dark?'rgba(126,166,224,.25)':'rgba(40,69,114,.18)')+';background:'+(dark?'rgba(18,28,48,.92)':'rgba(255,255,255,.92)')+';color:'+(dark?'#7ea6e0':'#284572')+';box-shadow:0 10px 28px rgba(0,0,0,.12);cursor:pointer;display:grid;place-items:center;backdrop-filter:blur(8px)';} styleBtn();
    document.body.appendChild(btn);

    var panel = document.createElement('div');
    panel.id = 'ff-settings-panel';
    function stylePanel(){var dark=document.documentElement.classList.contains('dark');var prev=panel.style.display;panel.style.cssText='position:fixed;right:16px;bottom:74px;z-index:99991;width:min(320px,calc(100vw - 32px));background:'+(dark?'#121c30':'#fff')+';color:'+(dark?'#e8eef8':'#172033')+';border:1px solid '+(dark?'#243650':'#dbe5f2')+';border-radius:18px;box-shadow:0 20px 50px rgba(0,0,0,'+(dark?'.35':'.16')+');padding:16px;display:'+(prev||'none')+';font:14px/1.4 Inter,system-ui,sans-serif';panel.querySelectorAll('select').forEach(function(sel){sel.style.background=dark?'#17243c':'#fff';sel.style.color=dark?'#e8eef8':'#172033';sel.style.borderColor=dark?'#243650':'#dbe5f2';});panel.querySelectorAll('span').forEach(function(sp){if(sp.style.fontSize==='12px')sp.style.color=dark?'#a8b7cc':'#5f6f85';});var c=panel.querySelector('#ff-settings-close');if(c)c.style.color=dark?'#a8b7cc':'#5f6f85';} stylePanel();
    panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><strong style="font-size:15px">Aparência</strong><button id="ff-settings-close" type="button" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#5f6f85">&times;</button></div>' +
      '<label style="display:block;margin-bottom:10px"><span style="display:block;font-size:12px;color:#5f6f85;margin-bottom:4px">Tema</span><select id="ff-set-theme" style="width:100%;padding:10px;border-radius:10px;border:1px solid #dbe5f2"><option value="system">Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label>' +
      '<label style="display:block;margin-bottom:10px"><span style="display:block;font-size:12px;color:#5f6f85;margin-bottom:4px">Densidade</span><select id="ff-set-density" style="width:100%;padding:10px;border-radius:10px;border:1px solid #dbe5f2"><option value="comfortable">Confortável</option><option value="compact">Compacta</option></select></label>' +
      '<label style="display:flex;gap:10px;align-items:center;margin-top:8px"><input id="ff-set-motion" type="checkbox"><span>Reduzir animações</span></label>' +
      '<p style="margin:12px 0 0;font-size:12px;color:#5f6f85">Essas preferências ficam salvas neste dispositivo.</p>';
    document.body.appendChild(panel);

    function sync() {
      panel.querySelector('#ff-set-theme').value = prefs.theme;
      panel.querySelector('#ff-set-density').value = prefs.density;
      panel.querySelector('#ff-set-motion').checked = !!prefs.reduceMotion;
    }
    sync();

    btn.addEventListener('click', function () { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; sync(); });
    panel.querySelector('#ff-settings-close').addEventListener('click', function () { panel.style.display = 'none'; });
    panel.querySelector('#ff-set-theme').addEventListener('change', function (e) { prefs.theme = e.target.value; save(prefs); apply(prefs); styleBtn(); stylePanel(); });
    panel.querySelector('#ff-set-density').addEventListener('change', function (e) { prefs.density = e.target.value; save(prefs); apply(prefs); });
    panel.querySelector('#ff-set-motion').addEventListener('change', function (e) { prefs.reduceMotion = e.target.checked; save(prefs); apply(prefs); });
    document.addEventListener('click', function (e) { if (!panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)) panel.style.display = 'none'; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureUI);
  else ensureUI();

  window.FF_SETTINGS = { get: function () { return Object.assign({}, prefs); }, set: function (next) { prefs = Object.assign({}, prefs, next); save(prefs); apply(prefs); } };
})();
