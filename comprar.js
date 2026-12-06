(function () {
  "use strict";
  var u = document.body.dataset;
  var endpoint = u.f + "mp-pagamento";
  var apiKey = u.k;
  var $ = function (id) { return document.getElementById(id); };
  var etapas = ["e-dados", "e-pix", "e-conferindo", "e-pronto", "e-cakto"];
  var pollTimer = null;
  var countdownTimer = null;

  function revealSurge() {
    var els = Array.prototype.slice.call(document.querySelectorAll("[data-surge]"));
    if (!els.length) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("visivel"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("visivel"); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", revealSurge);
  else revealSurge();

  var PLANOS = {
    mensal:   { id: "mensal",    nome: "Pro Mensal",    preco: "R$ 9,90",  detalhe: "por mês, cobrança automática (cancele quando quiser)", valor: 9.90,  recorrente: true },
    anual:    { id: "anual",     nome: "Pro Anual",     preco: "R$ 79,90", detalhe: "por ano, cobrança automática (melhor custo-benefício)", valor: 79.90, recorrente: true },
    vitalicio:{ id: "vitalicio", nome: "Pro Vitalício", preco: "R$ 39,90", detalhe: "pagamento único, acesso vitalício", valor: 39.90, recorrente: false }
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
    var nome = $("plano-nome");
    var preco = $("plano-preco");
    var detalhe = $("plano-detalhe");
    var precoPix = $("preco-pix");
    if (nome) nome.textContent = p.nome;
    if (preco) preco.textContent = p.preco;
    if (detalhe) detalhe.textContent = p.detalhe;
    if (precoPix) precoPix.textContent = p.preco;

    var bPix = $("b-pix");
    var bCartao = $("b-cartao");
    var nota = $("m-plano-nota");
    if (p.recorrente) {
      if (bPix) { bPix.textContent = "Assinar (cobrança automática)"; bPix.dataset.mode = "assinatura"; }
      if (bCartao) { bCartao.style.display = "none"; }
      if (nota) nota.textContent = "Assinatura recorrente pelo Mercado Pago: a cobrança renova automaticamente no cartão. Você pode cancelar quando quiser.";
    } else {
      if (bPix) { bPix.textContent = "Pagar com Pix"; bPix.dataset.mode = "pix"; }
      if (bCartao) { bCartao.style.display = ""; bCartao.textContent = "Cartão ou boleto"; }
      if (nota) nota.textContent = "Pagamento único. Após confirmação, o acesso vitalício é liberado para o seu e-mail.";
    }
    try {
      var url = new URL(location.href);
      url.searchParams.set("plano", planoAtual);
      history.replaceState(null, "", url.toString());
    } catch (e) {}
  }

  function mostrar(id) {
    etapas.forEach(function (e) {
      var el = $(e);
      if (el) el.classList.toggle("ativa", e === id);
    });
  }

  function msg(el, text) {
    el.textContent = text || "";
    el.classList.toggle("show", !!text);
  }

  function emailValido(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }

  function normalizarEmail(v) {
    return String(v || "").trim().toLowerCase();
  }

  function lerDados() {
    var email = normalizarEmail($("email").value);
    var nome = String($("nome").value || "").trim();
    var aceite = $("aceite").checked;
    var m = $("m-dados");
    if (!emailValido(email)) { msg(m, "Digite um e-mail válido. É nele que seu acesso será liberado."); $("email").focus(); return null; }
    if (!aceite) { msg(m, "Marque que você leu e aceitou os Termos e a Política de Privacidade."); return null; }
    msg(m, "");
    try { localStorage.setItem("ff_email", email); } catch (e) {}
    return { email: email, nome: nome };
  }

  function setLoading(btn, on, label) {
    btn.disabled = on;
    btn.textContent = label;
  }

  function redirectTo(url) {
    window.location.href = url;
  }

  async function criarCobranca(body) {
    var res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": apiKey, "Authorization": "Bearer " + apiKey },
      body: JSON.stringify(body)
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.mensagem || data.message || (typeof data.erro === "string" ? data.erro : null) || "Não foi possível iniciar o pagamento.");
    return data;
  }

  async function checarPagamento(id) {
    var url = endpoint + "?id=" + encodeURIComponent(id) + "&email=" + encodeURIComponent(normalizarEmail($("email").value));
    var res = await fetch(url, { headers: { "apikey": apiKey, "Authorization": "Bearer " + apiKey } });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.mensagem || data.message || (typeof data.erro === "string" ? data.erro : null) || "Não foi possível confirmar o pagamento.");
    return data;
  }

  function iniciarPolling(id) {
    pararPolling();
    var tentativas = 0;
    pollTimer = setInterval(async function () {
      tentativas++;
      if (tentativas > 120) { pararPolling(); $("s-conf").textContent = "Demorou mais que o esperado. Se você já pagou, clique em \"Entrar no FinanceFlow\" em alguns instantes."; mostrar("e-conferindo"); return; }
      try {
        var r = await checarPagamento(id);
        if (r.status === "approved") { pararPolling(); $("p-email").textContent = normalizarEmail($("email").value); mostrar("e-pronto"); }
        else if (r.status === "rejected" || r.status === "cancelled") { pararPolling(); msg($("m-dados"), "O pagamento não foi aprovado. Tente novamente ou escolha outra forma."); mostrar("e-dados"); }
        else { $("s-pix").textContent = "Aguardando o pagamento (conferido agora há pouco)"; }
      } catch (e) { /* silêncio: tenta de novo */ }
    }, 5000);
  }

  function pararPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }
  function pararCountdown() { if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; } }

  function iniciarCountdown(segundos) {
    pararCountdown();
    var restam = segundos;
    var el = $("tempo");
    function render() {
      var m = Math.floor(restam / 60);
      var s = restam % 60;
      el.textContent = m + ":" + String(s).padStart(2, "0");
    }
    render();
    countdownTimer = setInterval(function () {
      restam--;
      if (restam <= 0) { pararCountdown(); el.textContent = "expirado"; $("s-pix").textContent = "O código expirou. Volte e gere um novo."; return; }
      render();
    }, 1000);
  }

  async function iniciarPix() {
    var dados = lerDados();
    if (!dados) return;
    var b = $("b-pix");
    setLoading(b, true, "Gerando Pix...");
    try {
      var r = await criarCobranca({ tipo: "pix", plano: planoAtual, nome: dados.nome, email: dados.email, modo: plano().recorrente ? "assinatura" : "pagamento_unico" });

      // Se backend já suportar assinatura por checkout redirect, respeita.
      var redirectUrl = r.init_point || r.checkout_url || r.subscription_url || r.url;
      if (redirectUrl && (plano().recorrente || r.type === "subscription" || r.tipo === "assinatura")) {
        setLoading(b, true, "Redirecionando...");
        redirectTo(redirectUrl);
        return;
      }

      if (!r.qr_code) throw new Error("Resposta inválida do pagamento.");
      $("qr").src = "data:image/png;base64," + r.qr_code_base64;
      $("copia").value = r.qr_code;
      $("preco-pix").textContent = plano().preco;
      mostrar("e-pix");
      iniciarCountdown(30 * 60);
      iniciarPolling(r.id);
    } catch (e) {
      mostrarCakto(e.message || "Falha ao gerar o Pix.");
    } finally {
      setLoading(b, false, plano().recorrente ? "Assinar (cobrança automática)" : "Pagar com Pix");
    }
  }

  async function iniciarAssinatura() {
    var dados = lerDados();
    if (!dados) return;
    var b = $("b-pix");
    setLoading(b, true, "Criando assinatura...");
    try {
      var r = await criarCobranca({ tipo: "assinatura", plano: planoAtual, nome: dados.nome, email: dados.email, modo: "assinatura", recorrente: true });
      var redirectUrl = r.init_point || r.checkout_url || r.subscription_url || r.url;
      if (redirectUrl) {
        setLoading(b, true, "Redirecionando para o Mercado Pago...");
        redirectTo(redirectUrl);
        return;
      }
      // fallback: se backend ainda não suporta assinatura mas retornou pix, mostra pix para não bloquear
      if (r.qr_code) {
        $("qr").src = "data:image/png;base64," + r.qr_code_base64;
        $("copia").value = r.qr_code;
        $("preco-pix").textContent = plano().preco;
        msg($("m-dados"), "A assinatura automática ainda não está ativa no backend. Foi gerado um Pix avulso deste plano.");
        mostrar("e-pix");
        iniciarCountdown(30 * 60);
        iniciarPolling(r.id);
        return;
      }
      throw new Error(r.erro || "Backend de assinatura ainda não configurado. É preciso criar a assinatura (preapproval) no Supabase/MP.");
    } catch (e) {
      msg($("m-dados"), e.message || "Não foi possível iniciar a assinatura automática.");
    } finally {
      setLoading(b, false, "Assinar (cobrança automática)");
    }
  }

  async function iniciarCartao() {
    var dados = lerDados();
    if (!dados) return;
    var b = $("b-cartao");
    setLoading(b, true, "Abrindo checkout...");
    try {
      var r = await criarCobranca({ tipo: "checkout", plano: planoAtual, nome: dados.nome, email: dados.email, modo: "pagamento_unico" });
      var url = r.init_point || r.checkout_url || r.url;
      if (!url) throw new Error("Resposta inválida do checkout.");
      window.location.href = url;
    } catch (e) {
      mostrarCakto(e.message || "Falha ao abrir o checkout.");
    } finally {
      setLoading(b, false, "Cartão ou boleto");
    }
  }

  function mostrarCakto(motivo) {
    msg($("m-dados"), "");
    $("s-conf").textContent = motivo;
    mostrar("e-cakto");
  }

  $("b-pix").addEventListener("click", function () {
    if (plano().recorrente) iniciarAssinatura();
    else iniciarPix();
  });
  $("b-cartao").addEventListener("click", iniciarCartao);

  $("b-copiar").addEventListener("click", async function () {
    var t = $("copia").value;
    try { await navigator.clipboard.writeText(t); this.textContent = "Copiado!"; setTimeout(function () { $("b-copiar").textContent = "Copiar"; }, 1600); }
    catch (e) { $("copia").select(); document.execCommand("copy"); this.textContent = "Copiado!"; }
  });

  $("b-voltar").addEventListener("click", function (e) { e.preventDefault(); pararPolling(); pararCountdown(); mostrar("e-dados"); });

  // Inicializa
  var salvo = ""; try { salvo = localStorage.getItem("ff_email") || ""; } catch (e) {}
  if (salvo) $("email").value = salvo;

  var pend = new URLSearchParams(location.search).get("pagamento");
  if (pend === "sucesso") { $("p-email").textContent = normalizarEmail($("email").value) || "sua conta"; mostrar("e-pronto"); }
  else if (pend === "pendente") { mostrar("e-conferindo"); $("s-conf").textContent = "Seu pagamento está pendente. Se você escolheu boleto, a confirmação pode levar até 3 dias úteis."; }
  else if (pend === "falha") { msg($("m-dados"), "O pagamento não foi concluído. Você pode tentar de novo."); }

  // Seleção de plano
  document.querySelectorAll("[data-plan-btn]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var p = btn.getAttribute("data-plan-btn");
      if (!PLANOS[p]) return;
      planoAtual = p;
      atualizarPlanoUI();
      msg($("m-dados"), "");
    });
  });

  // Permite link direto ?plano=vitalicio
  atualizarPlanoUI();
})();
