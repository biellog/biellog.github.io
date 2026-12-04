(function () {
  'use strict';
  var CFG = { enabled: true };
  function loadCfg() {
    return fetch('financeflow-config.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function collectSignals() {
    var text = (document.body && document.body.innerText) ? document.body.innerText : '';
    var signals = [];
    var hasNeg = /despesa|gasto|saída|saida|-/i.test(text);
    var hasMeta = /meta|objetivo/i.test(text);
    var hasOrcamento = /orçamento|orcamento|limite/i.test(text);
    var hasInvest = /invest/i.test(text);
    var hasReceita = /receita|salário|salario|renda/i.test(text);
    return { text: text, hasNeg: hasNeg, hasMeta: hasMeta, hasOrcamento: hasOrcamento, hasInvest: hasInvest, hasReceita: hasReceita };
  }

  function buildTips(s) {
    var tips = [];
    tips.push({ icon: '✨', title: 'Resumo inteligente', body: 'Revise seus maiores gastos da semana e defina um teto para a categoria que mais pesa.' });
    if (s.hasNeg) tips.push({ icon: '📉', title: 'Ponto de atenção', body: 'Identifique despesas recorrentes pequenas: elas costumam somar mais do que parecem no fim do mês.' });
    if (!s.hasMeta) tips.push({ icon: '🎯', title: 'Crie uma meta', body: 'Defina uma meta simples (reserva de emergência ou objetivo curto) para dar direção ao seu dinheiro.' });
    if (!s.hasOrcamento) tips.push({ icon: '📊', title: 'Orçamento por categoria', body: 'No Pro, você pode definir limites por categoria e receber alertas antes de estourar.' });
    if (s.hasInvest) tips.push({ icon: '📈', title: 'Consistência', body: 'Aportes regulares costumam ter mais impacto do que tentar acertar o melhor momento.' });
    tips.push({ icon: '🔒', title: 'Dica Pro', body: 'Faça upgrade para liberar relatórios avançados, exportação e insights de IA mais completos.' });
    return tips.slice(0, 4);
  }

  function ensurePanel() {
    if (document.getElementById('ff-ai-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'ff-ai-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Abrir insights de IA');
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l1.8 4.7L18.5 8.5l-4.7 1.8L12 15l-1.8-4.7L5.5 8.5l4.7-1.8L12 2z"/><path d="M19 15l.9 2.1 2.1.9-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/><path d="M5 14l.6 1.4L7 16l-1.4.6L5 18l-.6-1.4L3 16l1.4-.6L5 14z"/></svg>';
    btn.style.cssText = 'position:fixed;right:16px;bottom:16px;right:74px;z-index:99990;width:48px;height:48px;border-radius:14px;border:1px solid rgba(40,69,114,.18);background:linear-gradient(135deg,#284572,#4a6fa5);color:#fff;box-shadow:0 10px 28px rgba(40,69,114,.35);cursor:pointer;display:grid;place-items:center';
    document.body.appendChild(btn);

    var panel = document.createElement('div');
    panel.id = 'ff-ai-panel';
    panel.style.cssText = 'position:fixed;right:16px;bottom:74px;right:16px;z-index:99991;width:min(360px,calc(100vw - 32px));background:#fff;color:#172033;border:1px solid #dbe5f2;border-radius:18px;box-shadow:0 20px 50px rgba(0,0,0,.16);padding:16px;display:none;font:14px/1.45 Inter,system-ui,sans-serif';
    panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><div><strong style="font-size:15px">Insights com IA</strong><div style="font-size:12px;color:#5f6f85">Sugestões automáticas para suas finanças</div></div><button id="ff-ai-close" type="button" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:#5f6f85">&times;</button></div><div id="ff-ai-tips" style="display:grid;gap:10px"></div><a href="comprar.html?plano=anual" style="display:inline-flex;margin-top:12px;padding:10px 12px;border-radius:10px;background:#284572;color:#fff;text-decoration:none;font-weight:700;font-size:13px">Desbloquear IA avançada</a>';
    document.body.appendChild(panel);

    function render() {
      var tips = buildTips(collectSignals());
      var wrap = panel.querySelector('#ff-ai-tips');
      wrap.innerHTML = tips.map(function (t) {
        return '<div style="padding:12px;border:1px solid #e6edf6;border-radius:12px;background:#f8faff"><div style="font-weight:700;margin-bottom:4px">' + t.icon + ' ' + t.title + '</div><div style="color:#5f6f85;font-size:13px">' + t.body + '</div></div>';
      }).join('');
    }

    btn.addEventListener('click', function () {
      var open = panel.style.display === 'none';
      panel.style.display = open ? 'block' : 'none';
      if (open) render();
    });
    panel.querySelector('#ff-ai-close').addEventListener('click', function () { panel.style.display = 'none'; });
    document.addEventListener('click', function (e) {
      if (!panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)) panel.style.display = 'none';
    });
  }

  function init() {
    loadCfg().then(function (cfg) {
      if (cfg && cfg.web_free && cfg.web_free.advanced_reports === 'sim') { /* keep enabled */ }
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensurePanel);
      else ensurePanel();
    });
  }
  init();
})();