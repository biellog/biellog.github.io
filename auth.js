(() => {
  'use strict';

  const container = document.getElementById('authContainer');
  const signUpForm = document.getElementById('signUpForm');
  const signInForm = document.getElementById('signInForm');
  const signUpPanel = document.querySelector('.form-panel--sign-up');
  const signInPanel = document.querySelector('.form-panel--sign-in');
  const overlaySignUpBtn = document.getElementById('overlaySignUp');
  const overlaySignInBtn = document.getElementById('overlaySignIn');
  const overlayLeft = document.getElementById('overlayLeft');
  const overlayRight = document.getElementById('overlayRight');
  const signUpTitle = document.querySelector('[data-sign-up-title]');
  const signInTitle = document.querySelector('[data-sign-in-title]');
  const statusToast = document.getElementById('statusToast');
  const forgotPasswordLink = document.getElementById('forgotPasswordLink');

  const mobileQuery = window.matchMedia('(max-width: 760px)');
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const STORAGE_KEY = 'financeflow-auth-remember';
  const SUPABASE_URL = 'https://tpzjajvkrrchynardlip.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_Cya_6cefsxCc7bZ5xS6UNQ_fpiI5mD5';
  let supabaseClient = null;
  function getSupabase() {
    if (supabaseClient) return supabaseClient;
    if (window.supabase && window.supabase.createClient) {
      supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storageKey: 'ff_sessao'
        }
      });
    }
    return supabaseClient;
  }

  let toastTimer = null;

  /* ---------- Utilities ---------- */

  function showToast(message) {
    statusToast.textContent = message;
    statusToast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      statusToast.classList.remove('is-visible');
    }, 3200);
  }

  function isMobile() {
    return mobileQuery.matches;
  }

  function getActivePanel() {
    return container.classList.contains('is-sign-up') ? signUpPanel : signInPanel;
  }

  function getInactivePanel() {
    return container.classList.contains('is-sign-up') ? signInPanel : signUpPanel;
  }

  function setPanelState(panel, active) {
    panel.setAttribute('aria-hidden', active ? 'false' : 'true');
    // inert keeps hidden panel out of tab order / AT on desktop; on mobile display:none handles it,
    // but inert is harmless and keeps behavior consistent.
    if (active) {
      panel.removeAttribute('inert');
    } else {
      panel.setAttribute('inert', '');
    }
  }

  function syncPanelStates() {
    const signUpActive = container.classList.contains('is-sign-up');
    setPanelState(signUpPanel, signUpActive);
    setPanelState(signInPanel, !signUpActive);

    // Overlay: in sign-in mode, right panel invites "Sign Up"; in sign-up mode, left invites "Sign In".
    if (overlayLeft && overlayRight) {
      setPanelState(overlayLeft, signUpActive);
      setPanelState(overlayRight, !signUpActive);
    }
  }

  function focusPanelTitle(panel) {
    const title = panel.querySelector('.form-title');
    if (!title) return;
    // Delay focus slightly so layout/visibility settles, especially on mobile.
    const delay = reduceMotionQuery.matches ? 0 : 50;
    window.setTimeout(() => {
      title.focus({ preventScroll: true });
      // Keep the card in view on mobile when switching.
      if (isMobile()) {
        const card = document.getElementById('auth-card');
        const top = card.getBoundingClientRect().top + window.scrollY - 12;
        window.scrollTo({ top: Math.max(0, top), behavior: reduceMotionQuery.matches ? 'auto' : 'smooth' });
      }
    }, delay);
  }

  function setMode(mode, opts = {}) {
    const { focusTitle = true, silent = false } = opts;
    const nextIsSignUp = mode === 'sign-up';
    const currentIsSignUp = container.classList.contains('is-sign-up');
    if (nextIsSignUp === currentIsSignUp) {
      if (focusTitle) focusPanelTitle(getActivePanel());
      return;
    }

    container.classList.toggle('is-sign-up', nextIsSignUp);
    container.dataset.mode = mode;
    syncPanelStates();
    clearFormFeedback(signInForm);
    clearFormFeedback(signUpForm);

    // Retrigger subtle form reveal animation
    const activeForm = (nextIsSignUp ? signUpPanel : signInPanel).querySelector('.auth-form');
    if (activeForm && !reduceMotionQuery.matches) {
      activeForm.querySelectorAll(':scope > *').forEach((el) => {
        el.style.animation = 'none';
        // force reflow
        void el.offsetHeight;
        el.style.animation = '';
      });
    }

    if (focusTitle) {
      focusPanelTitle(nextIsSignUp ? signUpPanel : signInPanel);
    }

    if (!silent) {
      // Announce mode change politely via toast only for screen readers? No, toast is visible.
      // We keep it quiet to avoid noise; focus move + aria-hidden is enough.
    }
  }

  /* ---------- Validation ---------- */

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function getFieldContainer(input) {
    return input.closest('.field');
  }

  function getErrorEl(input) {
    const described = input.getAttribute('aria-describedby') || '';
    const id = described.split(/\s+/).find((token) => token.endsWith('Error'));
    return id ? document.getElementById(id) : getFieldContainer(input)?.querySelector('.field-error');
  }

  function setFieldError(input, message) {
    const container = getFieldContainer(input);
    const errorEl = getErrorEl(input);
    if (container) {
      container.classList.toggle('has-error', Boolean(message));
      container.classList.toggle('is-valid', !message && input.value.trim() !== '');
    }
    if (errorEl) errorEl.textContent = message;
    if (message) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  }

  function clearFieldError(input) {
    setFieldError(input, '');
  }

  function validateName(input) {
    const value = input.value.trim();
    if (!value) return 'Informe seu nome.';
    if (value.length < 2) return 'O nome deve ter pelo menos 2 caracteres.';
    return '';
  }

  function validateEmail(input) {
    const value = input.value.trim();
    if (!value) return 'Informe seu e-mail.';
    if (!emailPattern.test(value)) return 'Digite um e-mail válido, como você@exemplo.com.';
    return '';
  }

  function validateSignInPassword(input) {
    const value = input.value;
    if (!value) return 'Informe sua senha.';
    return '';
  }

  function validateSignUpPassword(input) {
    const value = input.value;
    if (!value) return 'Crie uma senha.';
    if (value.length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
    if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
      return 'Use pelo menos uma letra e um número.';
    }
    return '';
  }

  function validateConfirmPassword(input, passwordInput) {
    const value = input.value;
    if (!value) return 'Confirme sua senha.';
    if (value !== passwordInput.value) return 'As senhas não coincidem.';
    return '';
  }

  function validateInput(input) {
    const id = input.id;
    let message = '';
    if (id === 'signupName') message = validateName(input);
    else if (id === 'signupEmail' || id === 'signInEmail') message = validateEmail(input);
    else if (id === 'signInPassword') message = validateSignInPassword(input);
    else if (id === 'signupPassword') message = validateSignUpPassword(input);
    else if (id === 'signupConfirm') {
      message = validateConfirmPassword(input, document.getElementById('signupPassword'));
    }
    setFieldError(input, message);
    return message;
  }

  function validateForm(form) {
    const inputs = Array.from(form.querySelectorAll('.field-input'));
    let firstInvalid = null;
    inputs.forEach((input) => {
      const message = validateInput(input);
      if (message && !firstInvalid) firstInvalid = input;
    });
    return { valid: !firstInvalid, firstInvalid };
  }

  function clearFormFeedback(form) {
    const feedback = form.querySelector('.form-feedback');
    if (feedback) {
      feedback.textContent = '';
      feedback.className = 'form-feedback';
    }
  }

  function setFormFeedback(form, message, type) {
    const feedback = form.querySelector('.form-feedback');
    if (!feedback) return;
    feedback.textContent = message;
    feedback.className = 'form-feedback' + (type ? ` is-${type}` : '');
  }

  /* ---------- Event wiring ---------- */

  // Mode switches
  overlaySignUpBtn.addEventListener('click', () => setMode('sign-up'));
  overlaySignInBtn.addEventListener('click', () => setMode('sign-in'));

  document.querySelectorAll('[data-switch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-switch');
      if (mode === 'sign-up' || mode === 'sign-in') setMode(mode);
    });
  });

  // Password toggles
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inputId = btn.getAttribute('data-toggle-password');
      const input = document.getElementById(inputId);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.setAttribute('aria-pressed', showing ? 'false' : 'true');
      btn.setAttribute('aria-label', showing ? 'Mostrar senha' : 'Ocultar senha');
      // Keep focus on the toggle for keyboard users.
      btn.focus({ preventScroll: true });
    });
  });

  // Live validation
  document.querySelectorAll('.field-input').forEach((input) => {
    input.addEventListener('blur', () => {
      // Only validate on blur if user has typed something or field was already touched as invalid.
      if (input.value.trim() !== '' || input.getAttribute('aria-invalid') === 'true') {
        validateInput(input);
        if (input.id === 'signupPassword') {
          const confirm = document.getElementById('signupConfirm');
          if (confirm.value) validateInput(confirm);
        }
      }
    });

    input.addEventListener('input', () => {
      if (input.getAttribute('aria-invalid') === 'true') {
        validateInput(input);
      } else {
        // Clear stale valid state when user edits.
        const container = getFieldContainer(input);
        if (container) container.classList.remove('is-valid');
      }
      if (input.id === 'signupPassword') {
        const confirm = document.getElementById('signupConfirm');
        if (confirm.value && confirm.getAttribute('aria-invalid') === 'true') {
          validateInput(confirm);
        }
      }
      clearFormFeedback(input.closest('form'));
    });
  });

  // Forgot password
  forgotPasswordLink.addEventListener('click', async (e) => {
    e.preventDefault();
    clearFormFeedback(signInForm);
    const emailInput = document.getElementById('signInEmail');
    const email = emailInput.value.trim();
    if (!email || !validateEmail(emailInput)) {
      setFieldError(emailInput, 'Informe um e-mail válido para recuperar a senha.');
      setFormFeedback(signInForm, 'Informe um e-mail válido para receber o link de recuperação.', 'error');
      emailInput.focus({ preventScroll: true });
      return;
    }
    setFieldError(emailInput, '');
    const sb = getSupabase();
    if (!sb) {
      setFormFeedback(signInForm, 'Serviço de autenticação indisponível. Recarregue a página.', 'error');
      return;
    }
    forgotPasswordLink.style.pointerEvents = 'none';
    forgotPasswordLink.style.opacity = '0.6';
    try {
      const redirectTo = new URL('app.html#entrar', window.location.href).href;
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      setFormFeedback(signInForm, `Enviamos um link de recuperação para ${email}. Confira sua caixa de entrada.`, 'success');
      showToast('Link de recuperação enviado.');
    } catch (err) {
      const msg = (err && err.message) ? err.message : '';
      let friendly = 'Não foi possível enviar o link de recuperação.';
      if (/rate|too many/i.test(msg)) friendly = 'Muitas tentativas. Aguarde um momento e tente novamente.';
      else if (msg) friendly = msg;
      setFormFeedback(signInForm, friendly, 'error');
    } finally {
      forgotPasswordLink.style.pointerEvents = '';
      forgotPasswordLink.style.opacity = '';
    }
  });

  // Social / provider buttons
  document.querySelectorAll('[data-social]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const provider = btn.getAttribute('data-social');
      const sb = getSupabase();
      if (!sb) {
        showToast('Serviço de autenticação indisponível. Recarregue a página.');
        return;
      }

      const redirectTo = new URL('app-spa.html', window.location.href).href;

      if (provider === 'GitHub') {
        btn.disabled = true;
        btn.classList.add('is-loading');
        try {
          sessionStorage.setItem('ff_just_logged_in', '1');
          const { error } = await sb.auth.signInWithOAuth({
            provider: 'github',
            options: { redirectTo }
          });
          if (error) throw error;
          // redirect happens automatically
        } catch (err) {
          const msg = (err && err.message) ? err.message : 'Não foi possível conectar com o GitHub.';
          showToast(msg);
          btn.disabled = false;
          btn.classList.remove('is-loading');
        }
        return;
      }

      if (provider === 'Email') {
        const isSignUp = container.classList.contains('is-sign-up');
        const emailInput = document.getElementById(isSignUp ? 'signupEmail' : 'signInEmail');
        const email = emailInput ? emailInput.value.trim() : '';
        if (!email || !validateEmail(emailInput)) {
          if (emailInput) {
            setFieldError(emailInput, 'Informe um e-mail válido para receber o link de acesso.');
            emailInput.focus({ preventScroll: true });
          }
          showToast('Digite seu e-mail para receber o link de acesso.');
          return;
        }
        setFieldError(emailInput, '');
        btn.disabled = true;
        btn.classList.add('is-loading');
        try {
          const { error } = await sb.auth.signInWithOtp({
            email,
            options: { emailRedirectTo: redirectTo }
          });
          if (error) throw error;
          showToast('Enviamos um link de acesso para seu e-mail.');
          const feedback = isSignUp ? document.getElementById('signUpFeedback') : document.getElementById('signInFeedback');
          if (feedback) {
            feedback.textContent = 'Link de acesso enviado para ' + email + '. Confira sua caixa de entrada.';
            feedback.className = 'form-feedback is-success';
          }
        } catch (err) {
          const msg = (err && err.message) ? err.message : 'Não foi possível enviar o link por e-mail.';
          showToast(msg);
        } finally {
          btn.disabled = false;
          btn.classList.remove('is-loading');
        }
        return;
      }
    });
  });

  // Submit handlers
  signInForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormFeedback(signInForm);
    const { valid, firstInvalid } = validateForm(signInForm);
    if (!valid) {
      setFormFeedback(signInForm, 'Revise os campos destacados para entrar.', 'error');
      firstInvalid.focus({ preventScroll: true });
      return;
    }

    const sb = getSupabase();
    if (!sb) {
      setFormFeedback(signInForm, 'Não foi possível conectar ao serviço de autenticação. Recarregue a página.', 'error');
      return;
    }

    const submitBtn = signInForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Entrando...';

    const email = document.getElementById('signInEmail').value.trim();
    const password = document.getElementById('signInPassword').value;
    const remember = document.getElementById('rememberMe').checked;

    try {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      saveRemembered(email, remember);
      setFormFeedback(signInForm, 'Login realizado com sucesso. Redirecionando...', 'success');
      showToast('Autenticação concluída. Redirecionando...');
      sessionStorage.setItem('ff_just_logged_in','1'); setTimeout(() => { window.location.href = 'app-spa.html'; }, 600);
    } catch (err) {
      const msg = (err && err.message) ? err.message : '';
      let friendly = 'Não foi possível entrar. Verifique seus dados.';
      if (/invalid login credentials/i.test(msg)) friendly = 'E-mail ou senha incorretos.';
      else if (/email not confirmed/i.test(msg)) friendly = 'Confirme seu e-mail antes de entrar.';
      else if (/too many requests|rate/i.test(msg)) friendly = 'Muitas tentativas. Aguarde um momento e tente novamente.';
      else if (msg) friendly = msg;
      setFormFeedback(signInForm, friendly, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Entrar';
    }
  });

  signUpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormFeedback(signUpForm);
    const { valid, firstInvalid } = validateForm(signUpForm);
    if (!valid) {
      setFormFeedback(signUpForm, 'Revise os campos destacados para criar sua conta.', 'error');
      firstInvalid.focus({ preventScroll: true });
      return;
    }

    const sb = getSupabase();
    if (!sb) {
      setFormFeedback(signUpForm, 'Não foi possível conectar ao serviço de autenticação. Recarregue a página.', 'error');
      return;
    }

    const submitBtn = signUpForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Criando conta...';

    const name = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;

    try {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: name, name } }
      });
      if (error) throw error;

      // If session exists, user is logged in immediately
      if (data && data.session) {
        setFormFeedback(signUpForm, 'Conta criada com sucesso! Redirecionando...', 'success');
        showToast('Conta criada com sucesso.');
        sessionStorage.setItem('ff_just_logged_in','1'); setTimeout(() => { window.location.href = 'app-spa.html'; }, 700);
        return;
      }

      // Otherwise email confirmation may be required
      setFormFeedback(signUpForm, 'Conta criada! Verifique seu e-mail para confirmar o cadastro e depois entre.', 'success');
      showToast('Conta criada. Confirme seu e-mail.');
      setTimeout(() => {
        setMode('sign-in', { focusTitle: false });
        document.getElementById('signInEmail').value = email;
        setFormFeedback(signInForm, 'Conta criada. Confirme seu e-mail e depois entre com sua senha.', 'success');
        signInForm.querySelector('#signInPassword').focus({ preventScroll: true });
      }, 1200);
    } catch (err) {
      const msg = (err && err.message) ? err.message : '';
      let friendly = 'Não foi possível criar sua conta.';
      if (/already registered|already exists|User already registered/i.test(msg)) friendly = 'Este e-mail já está cadastrado. Tente entrar.';
      else if (/password/i.test(msg) && /weak|short/i.test(msg)) friendly = 'A senha é muito fraca. Use uma senha mais forte.';
      else if (/invalid email/i.test(msg)) friendly = 'Digite um e-mail válido.';
      else if (msg) friendly = msg;
      setFormFeedback(signUpForm, friendly, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Criar conta';
    }
  });

  // Keep panel states consistent across responsive breakpoint changes.
  function handleBreakpointChange() {
    syncPanelStates();
  }
  if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', handleBreakpointChange);
  else mobileQuery.addListener(handleBreakpointChange);

  // Remember Me persistence
  function loadRemembered() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && data.remember && data.email) {
        const emailInput = document.getElementById('signInEmail');
        const remember = document.getElementById('rememberMe');
        emailInput.value = data.email;
        remember.checked = true;
      }
    } catch (_) { /* ignore storage errors */ }
  }

  function saveRemembered(email, remember) {
    try {
      if (remember) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ remember: true, email }));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) { /* ignore storage errors */ }
  }

  // Hash-driven mode (#criar, #entrar, #testar)
  function applyHashMode() {
    const h = (location.hash || '').toLowerCase();
    if (h === '#criar' || h === '#cadastro' || h === '#signup') setMode('sign-up', { focusTitle: false, silent: true });
    else if (h === '#entrar' || h === '#login' || h === '#signin' || h === '#testar') setMode('sign-in', { focusTitle: false, silent: true });
  }

  async function checkExistingSession() {
    try {
      const sb = getSupabase();
      if (!sb) return;
      const { data } = await sb.auth.getSession();
      if (data && data.session) {
        window.location.replace('app-spa.html');
      }
    } catch (_) {}
  }

  // Floating actions
  const fabConta = document.getElementById('fabConta');
  if (fabConta) {
    fabConta.addEventListener('click', () => {
      setMode('sign-in');
      const email = document.getElementById('signInEmail');
      if (email) email.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: reduceMotionQuery.matches ? 'auto' : 'smooth' });
    });
  }

  // Initial state
  loadRemembered();
  syncPanelStates();
  applyHashMode();
  window.addEventListener('hashchange', applyHashMode);
  checkExistingSession();
})();