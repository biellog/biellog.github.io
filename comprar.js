(function () {
  "use strict";
  var u = document.body.dataset;
  var endpoint = u.f + "mp-pagamento";
  var apiKey = u.k;
  var $ = function (id) { return document.getElementById(id); };
  var etapas = ["e-dados", "e-pix", "e-conferindo", "e-pronto", "e-cakto"];
  var pollTimer = null;
  var countdownTimer = null;

  var PLANOS = {
    mensal:   { id: "mensal",   nome: "Pro Mensal",   preco: "R$ 9,90",  detalhe: "por mês, cancele quando quiser", valor: 9.90 },
    anual:    { id: "anual",    nome: "Pro Anual",    preco: "R$ 79,90", detalhe: "por ano, melhor custo-benefício", valor: 79.90 },
    vitalicio:{ id: "vitalicio",nome: "Pro Vitalício",preco: "R$ 39,90", detalhe: "pagamento único, acesso vitalício", valor: 39.90 }
  };

  function getPlano() {
    var p = new URLSearchParams(location.search).get("plano");
    return PLANOS[p] ? p : "anual";
  }

  var planoAtual = getPlano();

  function plano() { return PLANOS[planoAtual]; }

  function atualizarPlanoUI() {
    var p = plano();
    document.querySelectorAll("[data-plan-btn]").forEach(function (btn) {
      var active = btn.getAttribute("data-plan-btn") === planoAtual;
      btn.classList.toggle("ativo", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    var nome = $("plano-nome"); if (nome) nome.textContent = p.nome;
    var preco = $("plano-preco"); if (preco) preco.textContent = p.preco;
    var detalhe = $("plano-detalhe"); if (detalhe) detalhe.textContent = p.detalhe;
    var precoPix = $("preco-pix"); if (precoPix) precoPix.textContent = p.preco;
    var url = new URL(location.href);
    url.searchParams.set("plano", planoAtual);
    history.replaceState(null, "", url.toString());
  }

  function mostrar(etapa) {
    etapas.forEach(function (id) { $(id).classList.toggle("ativa", id === etapa); });
  }

  function api(payload) {
    payload.plano = planoAtual;
    payload.valor = plano().valor;
    payload.origem = location.origin + location.pathname;
    return fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: apiKey, Authorization: "Bearer " + apiKey },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) { return { status: res.status, json: json || {} }; });
    }).catch(function () { return { status: 0, json: {} }; });
  }

  function setMsg(texto) {
    var el = $("m-dados");
    el.textContent = texto;
    el.className = "msg erro";
  }

  function sessSet(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function sessGet(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }

  function emailDaSessao() {
    var e = new URLSearchParams(location.search).get("email");
    if (e) return e;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k)) {
          var d = JSON.parse(localStorage.getItem(k));
          if (d && d.user && d.user.email) return d.user.email;
        }
      }
    } catch (err) {}
    return "";
  }

  function validar() {
    var email = $("email").value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMsg("Confira o e-mail. Ele precisa ser o mesmo da sua conta do FinanceFlow.");
      $("email").focus();
      return null;
    }
    if (!$("aceite").checked) {
      setMsg("Para continuar, aceite os Termos de Uso e a Política de Privacidade.");
      return null;
    }
    $("m-dados").textContent = "";
    return { email: email, nome: $("nome").value.trim().slice(0, 60) };
  }

  function setLoading(on, btn, label) {
    ["b-pix", "b-cartao"].forEach(function (id) { $(id).disabled = on; });
    if (btn) btn.textContent = on ? "Um momento..." : label;
  }

  function erroApi(res) {
    if (res.status === 503) { mostrarCakto(); return; }
    if (res.status === 429) { setMsg("Muitos pedidos em pouco tempo. Espere alguns minutos e tente de novo."); return; }
    if (res.status === 0) { setMsg("Sem conexão com a internet. Confira e tente de novo."); return; }
    setMsg((res.json && res.json.mensagem) || "Não foi possível iniciar o pagamento agora. Tente de novo em instantes.");
  }

  function mostrarCakto() {
    if (!u.cakto) { setMsg("O pagamento está temporariamente indisponível. Escreva para o suporte."); return; }
    $("b-cakto").href = u.cakto;
    mostrar("e-cakto");
  }

  function iniciarPix(dados) {
    $("qr").src = "data:image/png;base64," + dados.qr_base64;
    $("copia").value = dados.copia_e_cola;
    $("s-pix").textContent = "Aguardando o pagamento";
    mostrar("e-pix");
    iniciarCountdown(dados.expira);
    iniciarPolling(dados.id, dados.email, "s-pix");
  }

  function iniciarCountdown(expira) {
    clearInterval(countdownTimer);
    var alvo = new Date(expira).getTime();
    function tick() {
      var rest = Math.max(0, Math.round((alvo - Date.now()) / 1000));
      $("tempo").textContent = String(Math.floor(rest / 60)).padStart(2, "0") + ":" + String(rest % 60).padStart(2, "0");
      if (!rest) {
        clearInterval(countdownTimer);
        $("s-pix").textContent = "Este código expirou. Gere outro para pagar.";
        sessSet("ff_pix", null);
      }
    }
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  function iniciarPolling(id, email, statusId) {
    clearTimeout(pollTimer);
    var inicio = Date.now();
    function poll() {
      if (document.hidden) { pollTimer = setTimeout(poll, 3000); return; }
      api({ acao: "status", id: id }).then(function (res) {
        if (res.json && res.json.liberado) { confirmado(email); return; }
        var st = res.json && res.json.status;
        if (st === "rejected" || st === "cancelled") {
          $(statusId).textContent = "O pagamento não foi concluído. Tente de novo.";
          sessSet("ff_pix", null);
          return;
        }
        if (st === "in_process" || st === "pending") {
          $(statusId).textContent = statusId === "s-pix" ? "Aguardando o pagamento" : "Pagamento em análise pelo Mercado Pago.";
        }
        if (Date.now() - inicio < 35 * 60 * 1000) pollTimer = setTimeout(poll, 3000);
      });
    }
    pollTimer = setTimeout(poll, 2500);
  }

  function confirmado(email) {
    clearTimeout(pollTimer);
    clearInterval(countdownTimer);
    sessSet("ff_pix", null);
    $("p-email").textContent = email || "o seu e-mail";
    mostrar("e-pronto");
    $("comprar").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  document.querySelectorAll("[data-plan-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      planoAtual = btn.getAttribute("data-plan-btn");
      atualizarPlanoUI();
    });
  });

  $("b-pix").addEventListener("click", function () {
    var dados = validar();
    if (!dados) return;
    setLoading(true, $("b-pix"), "Pagar com Pix");
    api({ acao: "pix", email: dados.email, nome: dados.nome }).then(function (res) {
      setLoading(false, $("b-pix"), "Pagar com Pix");
      if (res.status !== 200 || !res.json.copia_e_cola) { erroApi(res); return; }
      var pix = { id: res.json.id, copia_e_cola: res.json.copia_e_cola, qr_base64: res.json.qr_base64, expira: res.json.expira, email: dados.email, plano: planoAtual };
      sessSet("ff_pix", pix);
      iniciarPix(pix);
    });
  });

  $("b-cartao").addEventListener("click", function () {
    var dados = validar();
    if (!dados) return;
    setLoading(true, $("b-cartao"), "Cartão ou boleto");
    api({ acao: "checkout", email: dados.email, nome: dados.nome }).then(function (res) {
      if (res.status !== 200 || !res.json.link || !/^https:\/\/([a-z0-9-]+\.)*mercadopago\.com(\.br)?\//.test(res.json.link)) {
        setLoading(false, $("b-cartao"), "Cartão ou boleto");
        erroApi(res);
        return;
      }
      sessSet("ff_email", dados.email);
      sessSet("ff_plano", planoAtual);
      location.href = res.json.link;
    });
  });

  $("b-copiar").addEventListener("click", function () {
    var input = $("copia");
    var btn = $("b-copiar");
    function ok() { btn.textContent = "Copiado"; setTimeout(function () { btn.textContent = "Copiar"; }, 2000); }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(input.value).then(ok, function () { input.select(); document.execCommand("copy"); ok(); });
    } else { input.select(); document.execCommand("copy"); ok(); }
  });

  $("b-voltar").addEventListener("click", function (e) {
    e.preventDefault();
    clearTimeout(pollTimer);
    clearInterval(countdownTimer);
    sessSet("ff_pix", null);
    mostrar("e-dados");
  });

  $("email").value = emailDaSessao();
  atualizarPlanoUI();

  var params = new URLSearchParams(location.search);
  var paymentId = params.get("payment_id") || params.get("collection_id");
  if (params.get("volta") && paymentId && /^\d+$/.test(paymentId)) {
    mostrar("e-conferindo");
    $("comprar").classList.add("visivel");
    setTimeout(function () { $("comprar").scrollIntoView({ block: "start" }); }, 60);
    if (params.get("volta") === "erro") $("s-conf").textContent = "O pagamento não foi concluído. Você pode tentar de novo.";
    iniciarPolling(paymentId, sessGet("ff_email") || $("email").value, "s-conf");
  } else {
    var pixSalvo = sessGet("ff_pix");
    if (pixSalvo && new Date(pixSalvo.expira).getTime() > Date.now() + 5000) {
      if (pixSalvo.plano && PLANOS[pixSalvo.plano]) { planoAtual = pixSalvo.plano; atualizarPlanoUI(); }
      $("email").value = pixSalvo.email;
      iniciarPix(pixSalvo);
      $("comprar").classList.add("visivel");
      setTimeout(function () { $("comprar").scrollIntoView({ block: "start" }); }, 60);
    }
  }

  var topo = $("topo");
  addEventListener("scroll", function () { topo.classList.toggle("rolou", scrollY > 8); }, { passive: true });

  var surge = document.querySelectorAll("[data-surge]");
  if ("IntersectionObserver" in window) {
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("visivel"); obs.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    surge.forEach(function (el, i) { el.style.transitionDelay = (i % 3) * 70 + "ms"; obs.observe(el); });
  } else {
    surge.forEach(function (el) { el.classList.add("visivel"); });
  }
})();
