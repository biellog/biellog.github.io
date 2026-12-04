(function () {
  'use strict';

  var CFG = {
    webFree: { transactionsPerMonth: 75, accounts: 1, export: false, advancedReports: false },
    plans: { monthly: 'R$ 9,90', yearly: 'R$ 79,90', lifetime: 'R$ 39,90' },
    upgradeUrl: 'comprar.html?plano=anual'
  };

  // Load runtime config if present
  fetch('financeflow-config.json', { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j) return;
      if (j.web_free) {
        CFG.webFree.transactionsPerMonth = +j.web_free.transactions_per_month || CFG.webFree.transactionsPerMonth;
        CFG.webFree.accounts = +j.web_free.accounts || CFG.webFree.accounts;
        CFG.webFree.export = j.web_free.export === 'sim';
        CFG.webFree.advancedReports = j.web_free.advanced_reports === 'sim';
      }
      if (j.plans) CFG.plans = j.plans;
    }).catch(function () {});

  function isWeb() {
    // Consider web mod as browser (not standalone Android wrapper markers)
    var ua = navigator.userAgent || '';
    var isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    var isAndroidApp = /FinanceFlowApp|wv/i.test(ua);
    return !isAndroidApp; // default web; Android webview app can be refined later
  }

  function monthKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function getUsage() {
    try { return JSON.parse(localStorage.getItem('ff_web_usage') || '{}'); } catch (e) { return {}; }
  }
  function setUsage(u) {
    try { localStorage.setItem('ff_web_usage', JSON.stringify(u)); } catch (e) {}
  }
  function incTx() {
    var k = monthKey();
    var u = getUsage();
    if (u.month !== k) u = { month: k, tx: 0 };
    u.tx = (u.tx || 0) + 1;
    setUsage(u);
    return u.tx;
  }
  function getTx() {
    var k = monthKey();
    var u = getUsage();
    if (u.month !== k) return 0;
    return u.tx || 0;
  }

  function ensureBanner() {
    if (document.getElementById('ff-limit-banner')) return document.getElementById('ff-limit-banner');
    var el = document.createElement('div');
    el.id = 'ff-limit-banner';
    el.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:99999;display:none;max-width:720px;margin:0 auto;padding:14px 16px;border-radius:16px;background:#172033;color:#fff;box-shadow:0 16px 40px rgba(0,0,0,.25);font:14px/1.45 Inter,system-ui,sans-serif;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap';
    el.innerHTML = '<div id="ff-limit-text" style="flex:1;min-width:220px"></div><div style="display:flex;gap:8px"><a id="ff-limit-upgrade" href="comprar.html?plano=anual" style="background:#fff;color:#284572;padding:10px 14px;border-radius:10px;text-decoration:none;font-weight:700">Fazer upgrade</a><button id="ff-limit-close" type="button" style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,.25);padding:10px 12px;border-radius:10px;font:inherit;cursor:pointer">Agora não</button></div>';
    document.body.appendChild(el);
    el.querySelector('#ff-limit-close').addEventListener('click', function () { el.style.display = 'none'; });
    return el;
  }

  function showBanner(msg) {
    var el = ensureBanner();
    el.querySelector('#ff-limit-text').textContent = msg;
    el.querySelector('#ff-limit-upgrade').href = CFG.upgradeUrl;
    el.style.display = 'flex';
  }

  function checkLimit() {
    if (!isWeb()) return;
    if (window.FF_PRO || (function(){try{var d=JSON.parse(localStorage.getItem("ff_pro_status")||"null");return !!(d&&d.pro);}catch(e){return false}})()) { var b=document.getElementById("ff-limit-banner"); if(b) b.style.display="none"; return; }
    var tx = getTx();
    var lim = CFG.webFree.transactionsPerMonth;
    if (tx >= lim) {
      showBanner('Você atingiu o limite de ' + lim + ' transações/mês do plano Web Grátis. Faça upgrade para continuar sem limites.');
    } else if (tx >= Math.floor(lim * 0.8)) {
      showBanner('Você já usou ' + tx + ' de ' + lim + ' transações este mês no Web Grátis. Considere fazer upgrade.');
    }
  }

  // Expose small API for future integration
  window.FF_LIMITS = {
    config: CFG,
    getTx: getTx,
    incTx: function () { var n = incTx(); checkLimit(); return n; },
    check: checkLimit,
    isWeb: isWeb
  };

  // Soft check on load and periodically
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', checkLimit);
  else checkLimit();
  setInterval(checkLimit, 60000);

  // Heuristic: watch for likely "save/add" clicks in SPA (best-effort, non-breaking)
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button, [role="button"]') : null;
    if (!btn) return;
    var txt = (btn.textContent || '').toLowerCase();
    if (/salvar|adicionar|lançar|lancar|nova transa|confirmar/.test(txt)) {
      // Don't count blindly on every click; just recheck soon
      setTimeout(checkLimit, 1200);
    }
  }, true);
})();
