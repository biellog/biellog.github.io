(function () {
  'use strict';
  var B = document.body.dataset;
  var ENDPOINT = B.f + 'mp-pagamento';
  var API_KEY = B.k;
  var $ = function (id) { return document.getElementById(id); };

  var PLANOS = {
    mensal:    { id: 'mensal',    nome: 'Pro Mensal',      preco: 9.90,  label: 'R$ 9,90',  detalhe: 'por mês, cancele quando quiser',     recorrente: true },
    anual:     { id: 'anual',     nome: 'Pro Anual',       preco: 39.90, label: 'R$ 39,90', detalhe: 'por ano, equivale a R$ 3,33/mês',   recorrente: true },
    vitalicio: { id: 'vitalicio', nome: 'Pro Vitalício', preco: 79.90, label: 'R$ 79,90', detalhe: 'pagamento único, seu para sempre', recorrente: false }
  };

  var planoAtual = 'vitalicio';
  var pedidoAtual = null;
  var timerPoll = null;
  var timerTempo = null;
  var mp = null;
  var cardForm = null;

  function plano() { return PLANOS[planoAtual] || PLANOS.vitalicio; }

  function show(id) {
    document.querySelectorAll('.etapa').forEach(function (el) { el.classList.toggle('ativa', el.id === id); });
  }
  function msg(id, texto, erro) {
    var el = $(id); if (!el) return;
    el.textContent = texto || '';
    el.className = 'mensagem' + (texto ? ' vis' : '') + (erro ? ' err' : '');
  }
  function emailValido(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

  function syncPlanoUI() {
    var p = plano();
    document.querySelectorAll('[data-plano]').forEach(function (el) {
      var on = el.getAttribute('data-plano') === p.id;
      el.classList.toggle('ativo', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var preco = $('plano-preco'); if (preco) preco.textContent = p.label; var pv=$('pix-valor'); if(pv) pv.textContent = p.label;
    var det = $('plano-detalhe'); if (det) det.textContent = p.detalhe;
    var nota = $('nota-plano'); if (nota) nota.textContent = p.recorrente
      ? 'Assinatura segura processada pelo Mercado Pago. O valor de ' + p.label + ' é cobrado automaticamente a cada período.'
      : 'Pagamento único processado pelo Mercado Pago. O acesso vitalício é liberado após a confirmação.';
    var bPix = $('btn-pix-txt'); if (bPix) bPix.textContent = p.recorrente ? 'Continuar para assinatura segura' : 'Gerar Pix';
    var bCartao = $('btn-cartao-txt'); if (bCartao) bCartao.textContent = p.recorrente ? 'Assinar com cartão' : 'Pagar com cartão';
  }

  function setPlano(id) {
    if (!PLANOS[id]) return;
    planoAtual = id;
    try { localStorage.setItem('ff_plano', id); } catch (e) {}
    syncPlanoUI();
  }

  function bindPlanoSelector() {
    document.querySelectorAll('[data-plano]').forEach(function (btn) {
      btn.addEventListener('click', function () { setPlano(btn.getAttribute('data-plano')); });
    });
  }

  function getDados() {
    var nome = (($('nome') || {}).value || '').trim();
    var email = (($('email') || {}).value || '').trim().toLowerCase();
    if (nome.length < 2) { msg('erro-dados', 'Digite seu nome para continuar.', true); return null; }
    if (!emailValido(email)) { msg('erro-dados', 'Digite um e-mail válido (o mesmo que você usa no FinanceFlow).', true); return null; }
    msg('erro-dados', '');
    return { nome: nome, email: email };
  }

  async function post(acao, body) {
    var r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': API_KEY, 'Authorization': 'Bearer ' + API_KEY },
      body: JSON.stringify(Object.assign({ acao: acao }, body))
    });
    var json = {};
    try { json = await r.json(); } catch (e) {}
    return { status: r.status, json: json };
  }

  async function criarPix() {
    var d = getDados();
    if (!d) return;
    var p = plano();
    var b = $('btn-pix');
    var bt = $('btn-pix-txt');
    if (b) b.disabled = true;
    if (bt) bt.textContent = 'Gerando...';
    msg('erro-dados', '');
    try {
      var payload = { email: d.email, nome: d.nome, plano: p.id, tipo: p.recorrente ? 'assinatura' : 'pix' };
      var r = await post(p.recorrente ? 'assinar' : 'criar-pix', payload);
      if (r.status !== 200) {
        msg('erro-dados', r.json.erro || 'Não foi possível iniciar o pagamento. Tente de novo.', true);
        return;
      }
      if (p.recorrente) {
        var link = r.json.init_point || r.json.checkout_url;
        if (!link) { msg('erro-dados', 'O Mercado Pago não retornou o link da assinatura. Tente de novo.', true); return; }
        try { localStorage.setItem('ff_pedido', JSON.stringify({ pedido: String(r.json.id || ''), email: d.email, nome: d.nome, plano: p.id, tipo: 'assinatura' })); } catch (e) {}
        msg('erro-dados', 'Redirecionando para o checkout seguro do Mercado Pago...');
        window.location.href = link;
        return;
      }
      pedidoAtual = { pedido: String(r.json.id), email: d.email, nome: d.nome, plano: p.id, tipo: 'pix' };
      try { localStorage.setItem('ff_pedido', JSON.stringify(pedidoAtual)); } catch (e) {}
      var qr = $('qr'); if (qr) qr.src = 'data:image/png;base64,' + r.json.qr_base64;
      var copia = $('copia'); if (copia) copia.value = r.json.copia_e_cola || '';
      var total = $('p-total'); if (total) total.textContent = p.label;
      iniciarContagem(r.json.expira);
      var pv=$('pix-valor'); if(pv) pv.textContent = p.label;
      show('e-pix');
      iniciarPolling();
    } catch (e) {
      msg('erro-dados', 'Falha de conex?o. Verifique sua internet e tente de novo.', true);
    } finally {
      if (b) b.disabled = false;
      if (bt) bt.textContent = p.recorrente ? 'Continuar para assinatura segura' : 'Gerar Pix';
    }
  }

  function iniciarContagem(expiraIso) {
    clearInterval(timerTempo);
    var alvo = new Date(expiraIso).getTime();
    function tick() {
      var rest = Math.max(0, alvo - Date.now());
      var m = Math.floor(rest / 60000);
      var s = Math.floor((rest % 60000) / 1000);
      var el = $('tempo');
      if (el) el.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      if (rest <= 0) { clearInterval(timerTempo); msg('s-pix', 'O Pix expirou. Volte e gere um novo.', true); }
    }
    tick();
    timerTempo = setInterval(tick, 1000);
  }

  function garantirSdkMp() {
    if (window.MercadoPago) return Promise.resolve();
    if (window.__mpSdkPromise) return window.__mpSdkPromise;
    window.__mpSdkPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://sdk.mercadopago.com/js/v2';
      s.async = true;
      s.onload = function () { window.MercadoPago ? resolve() : reject(new Error('SDK MP indisponível')); };
      s.onerror = function () { reject(new Error('Falha ao carregar SDK do Mercado Pago')); };
      document.head.appendChild(s);
    });
    return window.__mpSdkPromise;
  }

  async function iniciarCartao() {
    var d = getDados();
    if (!d) return;
    var p = plano();
    if (p.recorrente) { return criarPix(); }
    msg('erro-dados', 'Carregando formulário seguro...');
    var b = $('btn-cartao');
    if (b) b.disabled = true;
    try {
      var cfg = await post('config', {});
      if (cfg.status !== 200 || !cfg.json.public_key) {
        msg('erro-dados', (cfg.json && cfg.json.erro) || 'Pagamento por cartão indisponível no momento. Use o Pix.', true);
        return;
      }
      await garantirSdkMp();
      if (!mp) mp = new window.MercadoPago(cfg.json.public_key, { locale: 'pt-BR' });
      await montarCardForm(d, p);
      msg('erro-dados', '');
      show('e-cartao');
    } catch (e) {
      console.error('[checkout cartao]', e);
      msg('erro-dados', 'Não foi possível carregar o pagamento por cartão. Use o Pix.', true);
    } finally {
      if (b) b.disabled = false;
    }
  }

  function montarCardForm(dados, p) {
    var container = $('form-checkout');
    if (!container) return Promise.reject(new Error('Formulário de cartão não encontrado.'));
    // se o container não for um form compatível com cardForm, faz fallback para checkout link
    if (container.tagName !== 'FORM') {
      return Promise.reject(new Error('Formulário incompatível'));
    }
    container.innerHTML = '';
    if (cardForm && typeof cardForm.unmount === 'function') {
      try { cardForm.unmount(); } catch (e) {}
    }
    return new Promise(function (resolve, reject) {
      try {
        cardForm = mp.cardForm({
          amount: String(p.preco.toFixed(2)),
          iframe: true,
          form: {
            id: 'form-checkout',
            cardNumber: { id: 'form-checkout__cardNumber', placeholder: 'N?mero do cart?o' },
            expirationDate: { id: 'form-checkout__expirationDate', placeholder: 'MM/AA' },
            securityCode: { id: 'form-checkout__securityCode', placeholder: 'CVV' },
            cardholderName: { id: 'form-checkout__cardholderName', placeholder: 'Nome no cartão' },
            issuer: { id: 'form-checkout__issuer', placeholder: 'Banco emissor' },
            installments: { id: 'form-checkout__installments', placeholder: 'Parcelas' },
            identificationType: { id: 'form-checkout__identificationType' },
            identificationNumber: { id: 'form-checkout__identificationNumber', placeholder: 'N?mero do documento' },
            cardholderEmail: { id: 'form-checkout__cardholderEmail', placeholder: 'E-mail' }
          },
          callbacks: {
            onFormMounted: function (err) {
              if (err) { reject(err); return; }
              var emailEl = $('form-checkout__cardholderEmail');
              if (emailEl && !emailEl.value) emailEl.value = dados.email;
              var nameEl = $('form-checkout__cardholderName');
              if (nameEl && !nameEl.value) nameEl.value = dados.nome;
              resolve();
            },
            onSubmit: function (event) {
              event.preventDefault();
              var data = cardForm.getCardFormData();
              finalizarCartao(dados, p, data);
            },
            onError: function (err) { console.error('[cardForm]', err); }
          }
        });
      } catch (e) { reject(e); }
    });
  }

  async function finalizarCartao(dados, p, cardData) {
    msg('s-cartao', 'Processando pagamento...');
    try {
      var r = await post('criar-cartao', {
        email: dados.email,
        nome: dados.nome,
        plano: p.id,
        token: cardData.token,
        issuer_id: cardData.issuerId,
        payment_method_id: cardData.paymentMethodId,
        installments: Number(cardData.installments || 1),
        payer: { email: cardData.cardholderEmail, identification: { type: cardData.identificationType, number: cardData.identificationNumber } }
      });
      if (r.status === 200 && r.json.aprovado) {
        try { localStorage.removeItem('ff_pedido'); } catch (e) {}
        var em = $('p-email'); if (em) em.textContent = dados.email;
        show('e-pronto');
        return;
      }
      if (r.status === 200 && r.json.status === 'in_process' || r.status === 200 && r.json.status === 'pending') {
        pedidoAtual = { pedido: String(r.json.id || ''), email: dados.email, nome: dados.nome, plano: p.id, tipo: 'cartao' };
        show('e-conferindo');
        iniciarPolling();
        return;
      }
      msg('s-cartao', (r.json && (r.json.erro || r.json.detail)) || 'Pagamento não aprovado. Verifique os dados do cartão.', true);
    } catch (e) {
      msg('s-cartao', 'Falha de conex?o ao processar o cart?o. Tente de novo.', true);
    }
  }

  function iniciarPolling() {
    clearInterval(timerPoll);
    timerPoll = setInterval(checar, 5000);
  }
  function pararPolling() { clearInterval(timerPoll); timerPoll = null; }

  async function checar() {
    if (!pedidoAtual) return;
    try {
      var r = await post('status', { pedido: pedidoAtual.pedido, email: pedidoAtual.email });
      if (r.status === 200 && r.json.pago) {
        pararPolling(); clearInterval(timerTempo);
        try { localStorage.removeItem('ff_pedido'); } catch (e) {}
        var em = $('p-email'); if (em) em.textContent = pedidoAtual.email;
        show('e-pronto');
      } else if (r.status === 200 && (r.json.status === 'rejected' || r.json.status === 'cancelled')) {
        pararPolling();
        msg('s-pix', 'Pagamento não aprovado. Tente novamente.', true);
      }
    } catch (e) {}
  }

  function copiar() {
    var el = $('copia'); if (!el) return;
    var txt = el.value || '';
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { msg('s-pix', 'Código copiado!'); }).catch(function () { fallbackCopy(el); });
    } else { fallbackCopy(el); }
  }
  function fallbackCopy(el) {
    el.select(); el.setSelectionRange(0, 99999);
    try { document.execCommand('copy'); msg('s-pix', 'Código copiado!'); } catch (e) { msg('s-pix', 'Copie o código manualmente.', true); }
  }

  function voltarDados() {
    pararPolling(); clearInterval(timerTempo);
    show('e-dados');
  }

  function planoFromUrl() {
    try {
      var p = new URLSearchParams(window.location.search).get('plano');
      if (p && PLANOS[p]) return p;
    } catch (e) {}
    return null;
  }

  function initFromUrl() {
    var fromUrl = planoFromUrl();
    if (fromUrl) {
      planoAtual = fromUrl;
    } else {
      try { var saved = localStorage.getItem('ff_plano'); if (saved && PLANOS[saved]) planoAtual = saved; } catch (e) {}
    }
    syncPlanoUI();
  }

  function bind() {
    bindPlanoSelector();
    var bp = $('btn-pix'); if (bp) bp.addEventListener('click', criarPix);
    var bc = $('btn-cartao'); if (bc) bc.addEventListener('click', iniciarCartao);
    var bcop = $('b-copiar'); if (bcop) bcop.addEventListener('click', copiar);
    var bv = $('b-voltar'); if (bv) bv.addEventListener('click', function (e) { e.preventDefault(); voltarDados(); });
    var nav = document.querySelector('.menu-bot');
    var menu = document.querySelector('.menu');
    if (nav && menu) nav.addEventListener('click', function () { menu.classList.toggle('aberto'); });
  }

  function retomarPedidoPendente() {
    try {
      var params = new URLSearchParams(window.location.search);
      var urlPlano = params.get('plano');
      var raw = localStorage.getItem('ff_pedido');
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || !data.pedido || !data.email) return;
      if (urlPlano && PLANOS[urlPlano] && data.plano && data.plano !== urlPlano) return;
      pedidoAtual = data;
      if (data.plano && PLANOS[data.plano]) { planoAtual = data.plano; syncPlanoUI(); }
      if (data.tipo === 'pix') { show('e-conferindo'); msg('s-conf', 'Retomando verificação do pagamento pendente...'); }
      else { show('e-conferindo'); msg('s-conf', 'Verificando confirmação do pagamento...'); }
      iniciarPolling();
      checar();
    } catch (e) {}
  }

  function revealSurge() {
    var els = document.querySelectorAll('[data-surge]');
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('visivel'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  }

  initFromUrl();
  bind();
  revealSurge();
  retomarPedidoPendente();
})();
