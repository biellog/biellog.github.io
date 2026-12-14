(function () {
  'use strict';
  var B = document.body.dataset;
  var ENDPOINT = B.f + 'mp-pagamento';
  var API_KEY = B.k;
  var $ = function (id) { return document.getElementById(id); };

  var PLANOS = {
    mensal:   { id: 'mensal',   nome: 'Pro Mensal',    preco: 9.90,  label: 'R$ 9,90',  detalhe: 'por m\u00eas, cancele quando quiser', recorrente: true },
    anual:    { id: 'anual',    nome: 'Pro Anual',     preco: 39.90, label: 'R$ 39,90', detalhe: 'por ano, melhor custo-benef\u00edcio', recorrente: true },
    vitalicio:{ id: 'vitalicio',nome: 'Pro Vital\u00edcio', preco: 79.90, label: 'R$ 79,90', detalhe: 'pagamento \u00fanico, seu para sempre', recorrente: false }
  };

  var ETAPAS = ['e-dados', 'e-pix', 'e-cartao', 'e-conferindo', 'e-pronto', 'e-cakto', 'e-assinatura'];
  var timer = null;
  var timerTempo = null;
  var card = null;
  var mpReady = false;
  var data = null;
  var planoAtual = 'anual';

  function plano() { return PLANOS[planoAtual] || PLANOS.anual; }

  function show(id) {
    ETAPAS.forEach(function (e) {
      var el = $(e);
      if (el) el.classList.toggle('ativa', e === id);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function msg(id, text, erro) {
    var el = $(id);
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
    var aceite = $('aceite') && $('aceite').checked;
    if (nome.length < 2) { msg('m-dados', 'Digite seu nome completo.', true); return null; }
    if (!emailValido(email)) { msg('m-dados', 'Digite um e-mail v\u00e1lido (o mesmo que voc\u00ea usa no app).', true); return null; }
    if (!aceite) { msg('m-dados', 'Confirme que voc\u00ea usou esse e-mail no cadastro do app.', true); return null; }
    msg('m-dados', '');
    return { nome: nome, email: email };
  }

  function syncPlanoUI() {
    var p = plano();
    document.querySelectorAll('[data-plan-btn]').forEach(function (btn) {
      var on = btn.getAttribute('data-plan-btn') === p.id;
      btn.classList.toggle('ativo', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if ($('plano-nome')) $('plano-nome').textContent = p.nome;
    if ($('plano-preco')) $('plano-preco').textContent = p.label;
    if ($('plano-detalhe')) $('plano-detalhe').textContent = p.detalhe;
    if ($('nota-plano')) $('nota-plano').textContent = p.recorrente
      ? 'Assinatura ' + (p.id === 'mensal' ? 'mensal' : 'anual') + ' no cart\u00e3o de cr\u00e9dito. O valor \u00e9 cobrado automaticamente a cada per\u00edodo. Cancele quando quiser pelo pr\u00f3prio app/conta do Mercado Pago.'
      : 'Pagamento \u00fanico via Pix ou cart\u00e3o. Sem mensalidade e sem renova\u00e7\u00e3o autom\u00e1tica.';
    // PIX só para vitalício (pagamento único). Recorrentes = cartão/assinatura.
    if ($('b-pix')) $('b-pix').style.display = p.recorrente ? 'none' : '';
    if ($('b-cartao')) $('b-cartao').textContent = p.recorrente ? 'Assinar com cart\u00e3o' : 'Pagar com cart\u00e3o';
    if ($('cartao-desc')) $('cartao-desc').textContent = p.recorrente
      ? 'Assinatura segura processada pelo Mercado Pago. O valor de ' + p.label + ' ser\u00e1 cobrado automaticamente por per\u00edodo.'
      : 'Pagamento seguro processado pelo Mercado Pago. O FinanceFlow n\u00e3o recebe nem guarda os dados do seu cart\u00e3o.';
    // atualiza hero/resumo conforme o plano escolhido
    var precoTxt = p.id === 'vitalicio' ? 'R$ 79,90' : p.label;
    var heroBtn = $('btn-comprar-hero');
    if (heroBtn) heroBtn.textContent = p.recorrente ? ('Assinar por ' + p.label) : ('Comprar por ' + precoTxt);
    var heroLabel = $('hero-plan-label');
    if (heroLabel) heroLabel.textContent = p.recorrente ? ('Plano ' + p.nome + ' \u00b7 ' + p.label) : 'Pagamento \u00fanico \u00b7 Pix aprovado na hora';
    var navPreco = $('nav-preco');
    if (navPreco) navPreco.textContent = 'Comprar ' + p.label;
    var pm = $('preco-main'); if (pm) pm.textContent = precoTxt;
    var pn = $('preco-nota'); if (pn) pn.textContent = p.detalhe;
    var pt = $('preco-total'); if (pt) pt.textContent = precoTxt;
    var ptc = $('preco-total-caption'); if (ptc) ptc.textContent = p.id === 'vitalicio' ? 'para sempre' : (p.id === 'anual' ? 'por ano' : 'por m\u00eas');
    try {
      var t = p.recorrente ? ('Assinar o FinanceFlow Pro ' + p.label) : ('Comprar o FinanceFlow Pro \u2014 ' + precoTxt + ', pagamento \u00fanico');
      document.title = t;
    } catch (e) {}
    // reset card form when plan changes (amount changes)
    if (card && typeof card.unmount === 'function') { try { card.unmount(); } catch (e) {} }
    card = null;
    mpReady = false;
  }

  function setPlano(id) {
    if (!PLANOS[id]) return;
    planoAtual = id;
    try { localStorage.setItem('ff_plano', id); } catch (e) {}
    syncPlanoUI();
  }

  async function post(acao, body) {
    var r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'apikey': API_KEY, 'authorization': 'Bearer ' + API_KEY },
      body: JSON.stringify(Object.assign({ acao: acao }, body || {}))
    });
    var j = {};
    try { j = await r.json(); } catch (e) {}
    return { status: r.status, json: j };
  }

  function errMsg(res) {
    var j = (res && res.json) || {};
    return j.mensagem || j.message || (typeof j.erro === 'string' ? j.erro : null) || 'N\u00e3o foi poss\u00edvel concluir o pagamento. Tente novamente.';
  }

  async function criarPix() {
    var d = getDados();
    if (!d) return;
    var p = plano();
    if (p.recorrente) { msg('m-dados', 'Os planos Mensal e Anual usam cart\u00e3o (assinatura autom\u00e1tica). Para pagar com Pix, escolha o Vital\u00edcio.', true); return; }
    var btn = $('b-pix');
    btn.disabled = true; btn.textContent = 'Gerando Pix...';
    msg('m-dados', '');
    try {
      var r = await post('criar-pix', { email: d.email, nome: d.nome, plano: p.id });
      if (r.status !== 200 || !r.json.id) { msg('m-dados', errMsg(r), true); return; }
      data = { pedido: r.json.id, plano: p.id, email: d.email, nome: d.nome, pix: r.json.pix || '', qr: r.json.qr_base64 || '' };
      $('qr').src = data.qr ? 'data:image/png;base64,' + data.qr : '';
      $('qr').style.display = data.qr ? '' : 'none';
      $('copia').value = data.pix;
      $('b-copiar').textContent = 'Copiar c\u00f3digo Pix';
      $('s-pix').textContent = 'Aguardando pagamento de ' + p.label + '...';
      msg('s-pix', '');
      show('e-pix');
      iniciarContagem(30 * 60);
      iniciarPoll();
    } catch (e) {
      console.error(e);
      msg('m-dados', 'Erro de conex\u00e3o. Verifique sua internet e tente novamente.', true);
    } finally {
      btn.disabled = false; btn.textContent = 'Pagar com Pix';
    }
  }

  async function criarCartaoOuAssinatura() {
    var d = getDados();
    if (!d) return;
    var p = plano();
    data = { plano: p.id, email: d.email, nome: d.nome };
    if (p.recorrente) {
      // assinatura via preapproval (cartão salvo no MP) - usamos checkout transparente de assinatura
      abrirAssinatura(p, d);
      return;
    }
    abrirCartao(p, d);
  }

  async function abrirCartao(p, d) {
    show('e-cartao');
    msg('m-cartao', '');
    if ($('cartao-desc')) $('cartao-desc').textContent = 'Pagamento seguro de ' + p.label + ' (pagamento \u00fanico) processado pelo Mercado Pago.';
    if (mpReady && card) return;
    try {
      var cfg = await post('config', {});
      if (cfg.status !== 200 || !cfg.json.public_key) { msg('m-cartao', errMsg(cfg) || 'Pagamento por cart\u00e3o indispon\u00edvel no momento.', true); return; }
      var mp = new window.MercadoPago(cfg.json.public_key, { locale: 'pt-BR' });
      var amount = String(p.preco.toFixed(2));
      card = mp.cardForm({
        amount: amount,
        iframe: true,
        form: {
          id: 'form-cartao',
          cardNumber: { id: 'cardNumber', placeholder: 'N\u00famero do cart\u00e3o' },
          expirationDate: { id: 'expirationDate', placeholder: 'MM/AA' },
          securityCode: { id: 'securityCode', placeholder: 'CVV' },
          cardholderName: { id: 'cardholderName', placeholder: 'Nome impresso no cart\u00e3o' },
          issuer: { id: 'issuer', placeholder: 'Banco emissor' },
          installments: { id: 'installments', placeholder: 'Parcelas' },
          identificationType: { id: 'identificationType' },
          identificationNumber: { id: 'identificationNumber', placeholder: 'N\u00famero do documento' },
          cardholderEmail: { id: 'cardholderEmail', placeholder: 'E-mail' }
        },
        callbacks: {
          onFormMounted: function (err) {
            if (err) { console.error(err); msg('m-cartao', 'N\u00e3o foi poss\u00edvel carregar o formul\u00e1rio do cart\u00e3o. Recarregue a p\u00e1gina.', true); return; }
            // preenche email
            var em = $('cardholderEmail'); if (em && !em.value) em.value = d.email;
            mpReady = true;
          },
          onSubmit: function (event) {
            event.preventDefault();
            enviarCartao();
          },
          onFetching: function (resource) {
            var btn = $('b-enviar-cartao');
            if (btn) { btn.disabled = true; btn.textContent = 'Processando pagamento...'; }
            return function () { if (btn) { btn.disabled = false; btn.textContent = 'Pagar ' + p.label; } };
          }
        }
      });
    } catch (e) {
      console.error(e);
      msg('m-cartao', 'Erro ao carregar o pagamento por cart\u00e3o. Tente novamente.', true);
    }
  }

  async function enviarCartao() {
    if (!card) return;
    var p = plano();
    msg('m-cartao', '');
    try {
      var d = card.getCardFormData();
      if (!d || !d.token) { msg('m-cartao', 'Confira os dados do cart\u00e3o e tente novamente.', true); return; }
      // garante valor do plano atual
      d.transaction_amount = Number(p.preco.toFixed(2));
      d.description = 'FinanceFlow Pro - ' + p.nome;
      d.payer = d.payer || {};
      d.payer.email = (data && data.email) || d.payer.email;
      var r = await post('pagar-cartao', { email: (data && data.email) || d.payer.email, nome: (data && data.nome) || '', plano: p.id, cartao: d });
      if (r.status === 200 && r.json.liberado) {
        parar();
        $('p-email').textContent = (data && data.email) || '';
        $('p-nome').textContent = (data && data.nome) || '';
        show('e-pronto');
        return;
      }
      if (r.status === 200 && r.json.status === 'in_process' || r.json.status === 'pending') {
        data.pedido = r.json.id;
        $('s-conf').textContent = 'Seu pagamento est\u00e1 em an\u00e1lise pelo Mercado Pago. Assim que for aprovado, o Pro ser\u00e1 liberado automaticamente.';
        show('e-conferindo');
        iniciarPoll();
        return;
      }
      var detalhe = r.json.detalhe || r.json.status_detail || '';
      var mapa = {
        cc_rejected_bad_filled_card_number: 'N\u00famero do cart\u00e3o incorreto.',
        cc_rejected_bad_filled_date: 'Data de validade incorreta.',
        cc_rejected_bad_filled_other: 'Confira os dados do cart\u00e3o.',
        cc_rejected_bad_filled_security_code: 'C\u00f3digo de seguran\u00e7a incorreto.',
        cc_rejected_blacklist: 'Este cart\u00e3o n\u00e3o pode ser usado. Tente outro meio de pagamento.',
        cc_rejected_call_for_authorize: 'O pagamento precisa ser autorizado pela operadora do cart\u00e3o.',
        cc_rejected_card_disabled: 'Este cart\u00e3o est\u00e1 desativado. Fale com a operadora ou use outro cart\u00e3o.',
        cc_rejected_duplicated_payment: 'Esse pagamento j\u00e1 foi feito. Se j\u00e1 cobrou, aguarde a libera\u00e7\u00e3o.',
        cc_rejected_high_risk: 'O pagamento foi recusado por seguran\u00e7a. Tente outro cart\u00e3o ou Pix.',
        cc_rejected_insufficient_amount: 'Saldo/limite insuficiente.',
        cc_rejected_invalid_installments: 'N\u00famero de parcelas inv\u00e1lido para este cart\u00e3o.',
        cc_rejected_max_attempts: 'Voc\u00ea atingiu o limite de tentativas. Tente outro cart\u00e3o.',
        cc_rejected_other_reason: 'O pagamento n\u00e3o foi aprovado. Tente outro cart\u00e3o ou Pix.'
      };
      msg('m-cartao', mapa[detalhe] || errMsg(r), true);
    } catch (e) {
      console.error(e);
      msg('m-cartao', 'Erro de conex\u00e3o ao processar o cart\u00e3o. Tente novamente.', true);
    }
  }

  async function abrirAssinatura(p, d) {
    // Para recorrente, criamos uma assinatura (preapproval) no servidor e redirecionamos/mostramos checkout.
    // O endpoint mp-pagamento aceita acao 'criar-assinatura' (preapproval) - vamos usar cartao/checkout transparente.
    // Como o cardForm do MP não cria preapproval direto, usamos fluxo: criar-assinatura no server que devolve init_point.
    show('e-assinatura');
    if ($('ass-desc')) $('ass-desc').textContent = 'Assinatura ' + p.nome + ' (' + p.label + '/' + (p.id === 'mensal' ? 'm\u00eas' : 'ano') + '). Voc\u00ea ser\u00e1 direcionado ao checkout seguro do Mercado Pago para confirmar o cart\u00e3o.';
    if ($('ass-plano')) $('ass-plano').textContent = p.nome;
    if ($('ass-preco')) $('ass-preco').textContent = p.label;
    if ($('ass-email')) $('ass-email').textContent = d.email;
    msg('m-ass', '');
    var btn = $('b-assinar');
    if (btn) { btn.disabled = false; btn.textContent = 'Continuar para o pagamento seguro'; }
  }

  async function confirmarAssinatura() {
    var p = plano();
    var d = data || getDados();
    if (!d) { show('e-dados'); return; }
    var btn = $('b-assinar');
    btn.disabled = true; btn.textContent = 'Criando assinatura...';
    msg('m-ass', '');
    try {
      var r = await post('criar-assinatura', { email: d.email, nome: d.nome, plano: p.id });
      if (r.status === 200 && r.json.init_point) {
        data.pedido = r.json.id;
        data.email = d.email;
        data.nome = d.nome;
        // redireciona para checkout do MP (assinatura)
        window.location.href = r.json.init_point;
        return;
      }
      msg('m-ass', errMsg(r), true);
    } catch (e) {
      console.error(e);
      msg('m-ass', 'Erro de conex\u00e3o ao criar a assinatura. Tente novamente.', true);
    } finally {
      btn.disabled = false; btn.textContent = 'Continuar para o pagamento seguro';
    }
  }

  function iniciarContagem(segundos) {
    clearInterval(timerTempo);
    var resto = segundos;
    function tick() {
      var m = Math.floor(resto / 60);
      var s = resto % 60;
      var el = $('tempo');
      if (el) el.textContent = 'Expira em ' + m + ':' + String(s).padStart(2, '0');
      if (resto <= 0) { clearInterval(timerTempo); if (el) el.textContent = 'Pix expirado. Gere um novo c\u00f3digo.'; }
      resto--;
    }
    tick();
    timerTempo = setInterval(tick, 1000);
  }

  function iniciarPoll() {
    clearInterval(timer);
    timer = setInterval(async function () {
      if (!data || !data.pedido) return;
      try {
        var r = await post('consultar', { pedido: data.pedido, email: data.email, plano: (data.plano || planoAtual) });
        if (r.status === 200 && r.json.liberado) {
          parar();
          if ($('p-email')) $('p-email').textContent = data.email || '';
          if ($('p-nome')) $('p-nome').textContent = data.nome || '';
          show('e-pronto');
        } else if (r.status === 200 && r.json.status) {
          var st = String(r.json.status);
          if ($('s-conf')) $('s-conf').textContent = 'Status: ' + st + '. Aguardando confirma\u00e7\u00e3o...';
        }
      } catch (e) { /* silencioso, tenta de novo */ }
    }, 5000);
  }

  function parar() { clearInterval(timer); clearInterval(timerTempo); }

  async function copiarPix() {
    var texto = ($('copia') && $('copia').value) || '';
    if (!texto) return;
    try { await navigator.clipboard.writeText(texto); $('b-copiar').textContent = 'C\u00f3digo copiado!'; }
    catch (e) {
      $('copia').select(); document.execCommand('copy');
      $('b-copiar').textContent = 'C\u00f3digo copiado!';
    }
  }

  function voltarDados() { parar(); show('e-dados'); }
  function abrirDuvidas() { var el = $('duvidas'); if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }

  function bind() {
    document.querySelectorAll('[data-plan-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () { setPlano(btn.getAttribute('data-plan-btn')); });
    });
    var bp = $('b-pix'); if (bp) bp.addEventListener('click', criarPix);
    var bc = $('b-cartao'); if (bc) bc.addEventListener('click', criarCartaoOuAssinatura);
    var bcop = $('b-copiar'); if (bcop) bcop.addEventListener('click', copiarPix);
    var bv = $('b-voltar'); if (bv) bv.addEventListener('click', voltarDados);
    var bvc = $('b-voltar-cartao'); if (bvc) bvc.addEventListener('click', voltarDados);
    var bva = $('b-voltar-ass'); if (bva) bva.addEventListener('click', voltarDados);
    var ba = $('b-assinar'); if (ba) ba.addEventListener('click', confirmarAssinatura);
    var bd = $('b-duvidas'); if (bd) bd.addEventListener('click', function (e) { e.preventDefault(); abrirDuvidas(); });
    var bcakto = $('b-cakto'); if (bcakto) bcakto.addEventListener('click', function(){ /* fallback cakto */ });
  }

  function initFromUrl() {
    try {
      var p = new URLSearchParams(location.search);
      var planoQ = (p.get('plano') || '').toLowerCase();
      if (PLANOS[planoQ]) planoAtual = planoQ;
      else {
        var saved = localStorage.getItem('ff_plano');
        if (PLANOS[saved]) planoAtual = saved;
      }
    } catch (e) {}
  }


  function revealSurge() {
    var els = Array.prototype.slice.call(document.querySelectorAll('[data-surge]'));
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('visivel'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('visivel'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  }
  // init
  revealSurge();
  initFromUrl();
  bind();
  syncPlanoUI();
})();
