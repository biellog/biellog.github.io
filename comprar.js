(function () {
  'use strict';
  var B = document.body.dataset;
  var ENDPOINT = B.f + 'mp-pagamento';
  var API_KEY = B.k;
  var $ = function (id) { return document.getElementById(id); };

  var PLANOS = {
    mensal:    { id: 'mensal',    nome: 'Pro Mensal',     preco: 9.90,  label: 'R$ 9,90',  detalhe: 'por m\u00eas, cancele quando quiser', recorrente: true },
    anual:     { id: 'anual',     nome: 'Pro Anual',      preco: 39.90, label: 'R$ 39,90', detalhe: 'por ano, melhor custo-benef\u00edcio', recorrente: true },
    vitalicio: { id: 'vitalicio', nome: 'Pro Vital\u00edcio', preco: 79.90, label: 'R$ 79,90', detalhe: 'pagamento \u00fanico, seu para sempre', recorrente: false }
  };

  var planoAtual = 'vitalicio';
  var mp = null;
  var cardForm = null;
  var timer = null;
  var timerTempo = null;
  var pedidoAtual = null;

  function plano() { return PLANOS[planoAtual] || PLANOS.vitalicio; }

  function show(id) {
    ['e-dados', 'e-pix', 'e-cartao', 'e-conferindo', 'e-pronto'].forEach(function (step) {
      var el = $(step);
      if (el) el.classList.toggle('ativa', step === id);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function msg(elId, text, erro) {
    var el = $(elId);
    if (!el) return;
    el.textContent = text || '';
    el.className = 'aviso ' + (text ? (erro ? 'erro' : 'ok') : '');
  }

  function emailValido(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
  }

  function getDados() {
    var nome = (($('nome') && $('nome').value) || '').trim();
    var email = (($('email') && $('email').value) || '').trim().toLowerCase();
    if (!nome || nome.length < 2) { msg('m-dados', 'Digite seu nome completo.', true); return null; }
    if (!emailValido(email)) { msg('m-dados', 'Digite um e-mail v\u00e1lido. Use o mesmo e-mail da sua conta no app.', true); return null; }
    var termos = $('aceite-termos');
    if (termos && !termos.checked) { msg('m-dados', 'Voc\u00ea precisa aceitar os Termos de Uso para continuar.', true); return null; }
    msg('m-dados', '');
    return { nome: nome, email: email };
  }

  async function post(acao, body) {
    var r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'apikey': API_KEY },
      body: JSON.stringify(Object.assign({ acao: acao }, body || {}))
    });
    var j = {};
    try { j = await r.json(); } catch (e) {}
    return { status: r.status, json: j };
  }

  function syncPlanoUI() {
    var p = plano();
    document.querySelectorAll('[data-plan-btn]').forEach(function (btn) {
      var on = btn.getAttribute('data-plan-btn') === p.id;
      btn.classList.toggle('ativo', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var nome = $('plano-nome');
    var preco = $('plano-preco');
    var detalhe = $('plano-detalhe');
    var pixTitulo = $('pix-titulo');
    var pixDesc = $('pix-desc');
    var cartaoTitulo = $('cartao-titulo');
    var cartaoDesc = $('cartao-desc');
    var btnCartao = $('b-cartao');
    var bPix = $('b-pix');
    var bEnviar = $('b-enviar-cartao');

    if (nome) nome.textContent = p.nome;
    if (preco) preco.textContent = p.label;
    if (detalhe) detalhe.textContent = p.detalhe;
    if (pixTitulo) pixTitulo.textContent = p.recorrente ? 'Assinatura pelo Mercado Pago' : 'Pagar com Pix';
    if (pixDesc) pixDesc.textContent = p.recorrente
      ? 'Voc\u00ea ser\u00e1 levado ao checkout seguro do Mercado Pago para ativar a assinatura ' + p.nome.toLowerCase() + '.'
      : 'A libera\u00e7\u00e3o \u00e9 autom\u00e1tica assim que o Pix for confirmado.';
    if (bPix) bPix.textContent = p.recorrente ? 'Continuar para assinatura segura' : 'Gerar Pix';
    if (cartaoTitulo) cartaoTitulo.textContent = p.recorrente ? 'Cart\u00e3o (pagamento \u00fanico)' : 'Cart\u00e3o de cr\u00e9dito';
    if (cartaoDesc) cartaoDesc.textContent = p.recorrente
      ? 'Para este plano, a cobran\u00e7a autom\u00e1tica \u00e9 feita pelo checkout seguro do Mercado Pago. Use o bot\u00e3o acima para assinar.'
      : 'Pagamento \u00fanico processado pelo Mercado Pago. O acesso vital\u00edcio \u00e9 liberado ap\u00f3s a confirma\u00e7\u00e3o.';
    if (btnCartao) {
      btnCartao.style.display = p.recorrente ? 'none' : '';
      btnCartao.textContent = 'Pagar com cart\u00e3o';
    }
    if (bEnviar) bEnviar.textContent = 'Pagar ' + p.label;
  }

  function setPlano(id) {
    if (!PLANOS[id]) return;
    planoAtual = id;
    try { localStorage.setItem('ff_plano', id); } catch (e) {}
    syncPlanoUI();
  }

  function bindPlanoSelector() {
    document.querySelectorAll('[data-plan-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () { setPlano(btn.getAttribute('data-plan-btn')); });
    });
  }

  async function criarPix() {
    var d = getDados();
    if (!d) return;
    var p = plano();
    var b = $('b-pix');
    if (b) { b.disabled = true; b.textContent = 'Gerando...'; }
    msg('m-dados', '');
    try {
      // Para planos recorrentes o backend cria preapproval e devolve init_point (checkout MP).
      // Para vitalício cria Pix e devolve qr_base64/copia_e_cola.
      var payload = { email: d.email, nome: d.nome, plano: p.id, tipo: p.recorrente ? 'assinatura' : 'pix' };
      var r = await post(p.recorrente ? 'assinar' : 'criar-pix', payload);
      if (r.status !== 200) {
        msg('m-dados', r.json.erro || 'N\u00e3o foi poss\u00edvel iniciar o pagamento. Tente de novo.', true);
        return;
      }
      // Assinatura recorrente: redireciona para checkout do Mercado Pago
      if (p.recorrente) {
        var link = r.json.init_point || r.json.checkout_url;
        if (!link) { msg('m-dados', 'O Mercado Pago n\u00e3o retornou o link da assinatura. Tente de novo.', true); return; }
        try { localStorage.setItem('ff_pedido', JSON.stringify({ pedido: String(r.json.id || ''), email: d.email, nome: d.nome, plano: p.id, tipo: 'assinatura' })); } catch (e) {}
        msg('m-dados', 'Redirecionando para o checkout seguro do Mercado Pago...', false);
        window.location.href = link;
        return;
      }
      // Pix (vitalício)
      pedidoAtual = { pedido: String(r.json.id), email: d.email, nome: d.nome, plano: p.id, tipo: 'pix' };
      try { localStorage.setItem('ff_pedido', JSON.stringify(pedidoAtual)); } catch (e) {}
      var qr = $('qr');
      if (qr) qr.src = 'data:image/png;base64,' + r.json.qr_base64;
      var copia = $('copia');
      if (copia) copia.value = r.json.copia_e_cola || '';
      var total = $('p-total');
      if (total) total.textContent = p.label;
      iniciarContagem(r.json.expira);
      show('e-pix');
      iniciarPolling();
    } catch (e) {
      msg('m-dados', 'Falha de conex\u00e3o. Verifique sua internet e tente de novo.', true);
    } finally {
      if (b) { b.disabled = false; b.textContent = p.recorrente ? 'Continuar para assinatura segura' : 'Gerar Pix'; }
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

  async function iniciarCartao() {
    var d = getDados();
    if (!d) return;
    var p = plano();
    if (p.recorrente) {
      // recorrente deve ir por assinatura (checkout MP)
      return criarPix();
    }
    msg('m-dados', 'Carregando formul\u00e1rio seguro...');
    var b = $('b-cartao');
    if (b) b.disabled = true;
    try {
      var cfg = await post('config', {});
      if (cfg.status !== 200 || !cfg.json.public_key) {
        msg('m-dados', cfg.json.erro || 'Pagamento por cart\u00e3o indispon\u00edvel no momento. Use o Pix.', true);
        return;
      }
      await garantirSdkMp();
      if (!mp) mp = new window.MercadoPago(cfg.json.public_key, { locale: 'pt-BR' });
      await montarCardForm(d, p);
      msg('m-dados', '');
      show('e-cartao');
    } catch (e) {
      console.error('[checkout cartao]', e);
      msg('m-dados', 'N\u00e3o foi poss\u00edvel carregar o pagamento por cart\u00e3o. Use o Pix.', true);
    } finally {
      if (b) b.disabled = false;
    }
  }

  function garantirSdkMp() {
    if (window.MercadoPago) return Promise.resolve();
    if (window.__mpSdkPromise) return window.__mpSdkPromise;
    window.__mpSdkPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://sdk.mercadopago.com/js/v2';
      s.async = true;
      s.onload = function () { window.MercadoPago ? resolve() : reject(new Error('SDK MP indispon\u00edvel')); };
      s.onerror = function () { reject(new Error('Falha ao carregar SDK do Mercado Pago')); };
      document.head.appendChild(s);
    });
    return window.__mpSdkPromise;
  }

  function montarCardForm(dados, p) {
    var container = $('form-checkout');
    if (!container) return Promise.reject(new Error('Formul\u00e1rio de cart\u00e3o n\u00e3o encontrado.'));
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
            cardNumber: { id: 'form-checkout__cardNumber', placeholder: 'N\u00famero do cart\u00e3o' },
            expirationDate: { id: 'form-checkout__expirationDate', placeholder: 'MM/AA' },
            securityCode: { id: 'form-checkout__securityCode', placeholder: 'C\u00f3digo de seguran\u00e7a' },
            cardholderName: { id: 'form-checkout__cardholderName', placeholder: 'Nome no cart\u00e3o' },
            issuer: { id: 'form-checkout__issuer', placeholder: 'Banco emissor' },
            installments: { id: 'form-checkout__installments', placeholder: 'Parcelas' },
            identificationType: { id: 'form-checkout__identificationType' },
            identificationNumber: { id: 'form-checkout__identificationNumber', placeholder: 'N\u00famero do documento' },
            cardholderEmail: { id: 'form-checkout__cardholderEmail', placeholder: 'E-mail' }
          },
          callbacks: {
            onFormMounted: function (err) {
              if (err) { reject(err); return; }
              var emailInput = $('form-checkout__cardholderEmail');
              if (emailInput) { emailInput.value = dados.email; emailInput.setAttribute('value', dados.email); }
              var nomeInput = $('form-checkout__cardholderName');
              if (nomeInput && !nomeInput.value) nomeInput.value = dados.nome;
              resolve();
            },
            onSubmit: function (event) {
              event.preventDefault();
              var data = cardForm.getCardFormData();
              enviarCartao(data, dados, p);
            },
            onFetching: function (resource) {
              var b = $('b-enviar-cartao');
              if (!b) return;
              if (resource) { b.disabled = true; b.textContent = 'Processando...'; }
              else { b.disabled = false; b.textContent = 'Pagar ' + p.label; }
            }
          }
        });
      } catch (e) { reject(e); }
    });
  }

  async function enviarCartao(cardData, dados, p) {
    msg('m-cartao', 'Processando pagamento com seguran\u00e7a...');
    var b = $('b-enviar-cartao');
    if (b) { b.disabled = true; b.textContent = 'Processando...'; }
    try {
      var r = await post('cartao', {
        email: (dados && dados.email) || cardData.cardholderEmail,
        nome: (dados && dados.nome) || '',
        plano: p.id,
        tipo: 'cartao',
        token: cardData.token,
        payment_method_id: cardData.paymentMethodId,
        identificacao: { tipo: cardData.identificationType, numero: cardData.identificationNumber }
      });
      if (r.status === 200 && r.json.liberado) {
        pedidoAtual = { pedido: String(r.json.id || ''), email: dados.email, nome: dados.nome, plano: p.id, tipo: 'cartao' };
        try { localStorage.setItem('ff_pedido', JSON.stringify(pedidoAtual)); } catch (e) {}
        mostrarSucesso(dados, p);
        return;
      }
      if (r.status === 200 && r.json.id) {
        // aprovado/pendente: inicia polling de status
        pedidoAtual = { pedido: String(r.json.id), email: dados.email, nome: dados.nome, plano: p.id, tipo: 'cartao' };
        try { localStorage.setItem('ff_pedido', JSON.stringify(pedidoAtual)); } catch (e) {}
        show('e-conferindo');
        iniciarPolling();
        return;
      }
      msg('m-cartao', r.json.erro || 'O pagamento n\u00e3o foi aprovado. Confira os dados do cart\u00e3o ou tente Pix.', true);
    } catch (e) {
      msg('m-cartao', 'Falha de conex\u00e3o ao enviar o pagamento. Tente de novo.', true);
    } finally {
      if (b) { b.disabled = false; b.textContent = 'Pagar ' + p.label; }
    }
  }

  function mostrarSucesso(dados, p) {
    parar();
    var email = (dados && dados.email) || (pedidoAtual && pedidoAtual.email) || '';
    var nome = (dados && dados.nome) || (pedidoAtual && pedidoAtual.nome) || '';
    var pNome = $('p-nome'); if (pNome) pNome.textContent = nome || 'Cliente';
    var pEmail = $('p-email'); if (pEmail) pEmail.textContent = email;
    var pPlano = $('p-plano'); if (pPlano) pPlano.textContent = (p && p.nome) || (pedidoAtual && PLANOS[pedidoAtual.plano] && PLANOS[pedidoAtual.plano].nome) || 'Pro';
    show('e-pronto');
  }

  function iniciarPolling() {
    parar();
    timer = setInterval(async function () {
      var data = pedidoAtual;
      try { if (!data) data = JSON.parse(localStorage.getItem('ff_pedido') || 'null'); } catch (e) {}
      if (!data || !data.pedido) return;
      try {
        var body = { id: data.pedido };
        if (data.tipo === 'assinatura') body.tipo = 'assinatura';
        var r = await post('status', body);
        if (r.status === 200 && r.json.aprovado) {
          parar();
          mostrarSucesso(data, PLANOS[data.plano] || plano());
        }
      } catch (e) { /* silencioso, tenta de novo */ }
    }, 5000);
  }

  function parar() {
    clearInterval(timer);
    clearInterval(timerTempo);
    timer = null;
    timerTempo = null;
  }

  async function copiarPix() {
    var texto = ($('copia') && $('copia').value) || '';
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      var b = $('b-copiar');
      if (b) { b.textContent = 'Copiado!'; setTimeout(function () { b.textContent = 'Copiar c\u00f3digo'; }, 1600); }
    } catch (e) {
      var c = $('copia'); if (c) { c.select(); document.execCommand('copy'); }
    }
  }

  function voltarDados() {
    parar();
    show('e-dados');
  }

  function retomarPedidoPendente() {
    try {
      var raw = localStorage.getItem('ff_pedido');
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || !data.pedido) return;
      if (data.plano && PLANOS[data.plano]) planoAtual = data.plano;
      pedidoAtual = data;
      syncPlanoUI();
      if (data.nome && $('nome')) $('nome').value = data.nome;
      if (data.email && $('email')) $('email').value = data.email;
      // Se voltou do checkout de assinatura/pix, conferir status automaticamente.
      var params = new URLSearchParams(window.location.search);
      var voltou = params.get('pagamento') || params.get('status') || params.get('collection_status');
      if (voltou || data.tipo === 'assinatura') {
        show('e-conferindo');
        iniciarPolling();
        // checagem imediata
        (async function(){
          try {
            var body = { id: data.pedido };
            if (data.tipo === 'assinatura') body.tipo = 'assinatura';
            var r = await post('status', body);
            if (r.status === 200 && r.json.aprovado) { mostrarSucesso(data, PLANOS[data.plano] || plano()); }
          } catch (e) {}
        })();
      }
    } catch (e) {}
  }

  function initFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var p = (params.get('plano') || '').toLowerCase();
    if (PLANOS[p]) planoAtual = p;
    else {
      try { var saved = localStorage.getItem('ff_plano'); if (PLANOS[saved]) planoAtual = saved; } catch (e) {}
    }
  }

  function bind() {
    var bPix = $('b-pix');
    var bCartao = $('b-cartao');
    var bCopiar = $('b-copiar');
    var bVoltar = $('b-voltar');
    var bVoltarCartao = $('b-voltar-cartao');
    var bJaPaguei = $('b-ja-paguei');
    if (bPix) bPix.addEventListener('click', criarPix);
    if (bCartao) bCartao.addEventListener('click', iniciarCartao);
    if (bCopiar) bCopiar.addEventListener('click', copiarPix);
    if (bVoltar) bVoltar.addEventListener('click', voltarDados);
    if (bVoltarCartao) bVoltarCartao.addEventListener('click', voltarDados);
    if (bJaPaguei) bJaPaguei.addEventListener('click', function () { show('e-conferindo'); iniciarPolling(); });
  }

  initFromUrl();
  bind();
  bindPlanoSelector();
  syncPlanoUI();
  retomarPedidoPendente();
})();


;(function(){
  function revelar(){
    var els=[].slice.call(document.querySelectorAll('[data-surge]'));
    if(!els.length) return;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce || !('IntersectionObserver' in window)){
      els.forEach(function(el){ el.classList.add('visivel'); });
      return;
    }
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if(!e.isIntersecting) return;
        var el=e.target;
        var d=parseInt(el.getAttribute('data-surge')||'0',10) || 0;
        el.style.transitionDelay = (d*70)+'ms';
        el.classList.add('visivel');
        io.unobserve(el);
      });
    }, {threshold:0.12});
    els.forEach(function(el){ io.observe(el); });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', revelar); else revelar();
})();
