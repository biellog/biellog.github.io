(function(){
  'use strict';

  function onlyDigits(v){ return String(v||'').replace(/\D/g,''); }

  function formatBRLFromDigits(digits){
    digits = onlyDigits(digits).replace(/^0+(?=\d)/,'');
    if(!digits) digits = '0';
    var n = parseInt(digits,10) || 0;
    var cents = n % 100;
    var ints = Math.floor(n/100);
    var intsStr = String(ints).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return intsStr + ',' + String(cents).padStart(2,'0');
  }

  function parseMoneyToDigits(raw){
    raw = String(raw||'').trim();
    if(!raw) return '0';
    // Canonical format already: 1.234,56
    if(/^\d{1,3}(\.\d{3})*,\d{2}$/.test(raw)) return onlyDigits(raw) || '0';
    // BR decimal: 150,5 / 150,50
    if(/^\d+,\d{1,2}$/.test(raw)){
      var p = raw.split(',');
      var ints = onlyDigits(p[0]) || '0';
      var c = (p[1] + '00').slice(0,2);
      return String(parseInt(ints,10) || 0) + c;
    }
    // BR decimal with extra digits (unlikely): 1,234
    if(/^\d+,\d{3,}$/.test(raw)){
      var p2 = raw.split(',');
      var ints2 = onlyDigits(p2[0]) || '0';
      var c2 = (p2[1] + '00').slice(0,2);
      return String(parseInt(ints2,10) || 0) + c2;
    }
    // EN decimal: 150.50
    if(/^\d+\.\d{1,2}$/.test(raw)){
      var p3 = raw.split('.');
      var ints3 = onlyDigits(p3[0]) || '0';
      var c3 = (p3[1] + '00').slice(0,2);
      return String(parseInt(ints3,10) || 0) + c3;
    }
    // Plain integer (e.g. "50" from String(50)) => whole reais
    if(/^\d+$/.test(raw)){
      return String(parseInt(raw,10) || 0) + '00';
    }
    return onlyDigits(raw) || '0';
  }

  function normalizeExistingValue(raw){
    return formatBRLFromDigits(parseMoneyToDigits(raw));
  }

  function setNativeValue(el, value){
    var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    var tracker = el._valueTracker; // React 16+ internal value tracker
    if(tracker){ try{ tracker.setValue(''); }catch(e){} }
    if(desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', {bubbles:true}));
  }

  function isMoneyInput(el){
    if(!el || el.tagName !== 'INPUT') return false;
    if(el.dataset.ffMoney === '1') return true;
    var ph = (el.getAttribute('placeholder') || '').toLowerCase();
    var aria = (el.getAttribute('aria-label') || '').toLowerCase();
    var name = (el.getAttribute('name') || '').toLowerCase();
    if(ph === '0,00' || ph === 'r$ 0,00') return true;
    if(/valor/.test(aria) || /valor/.test(name)) return true;
    var wrap = el.closest('div');
    if(wrap){
      var label = wrap.querySelector('label');
      if(label && /valor/i.test(label.textContent || '')) return true;
      var prev = wrap.previousElementSibling;
      if(prev && /valor/i.test(prev.textContent || '')) return true;
    }
    var parent = el.parentElement;
    if(parent){
      var lbl = parent.querySelector('label, .text-xs, b');
      if(lbl && /valor\s*\(?r\$?\)?|^valor$/i.test((lbl.textContent||'').trim())) return true;
    }
    return false;
  }

  function enhanceMoneyInput(el){
    if(!el || el.dataset.ffMoneyBound === '1') return;
    if(!isMoneyInput(el)) return;
    el.dataset.ffMoneyBound = '1';
    el.dataset.ffMoney = '1';
    el.setAttribute('inputmode','numeric');
    el.setAttribute('autocomplete','off');
    el.setAttribute('autocorrect','off');
    el.setAttribute('spellcheck','false');
    el.placeholder = '0,00';

    function caretEnd(){
      try{ var len = (el.value||'').length; el.setSelectionRange(len, len); }catch(e){}
    }

    function applyFormatted(formatted){
      if(el.value !== formatted){
        setNativeValue(el, formatted);
      }
      caretEnd();
    }

    function digitsFromEl(){
      // Field is kept in canonical BR format, so digits represent cents.
      return onlyDigits(el.value) || '0';
    }

    function isAllSelected(){
      try{
        return el.selectionStart === 0 && el.selectionEnd === (el.value || '').length && (el.value || '').length > 0;
      }catch(e){ return false; }
    }

    function handleDigit(d){
      var digits = isAllSelected() ? '0' : digitsFromEl();
      // limit to 12 digits (up to 999.999.999,99)
      var clean = digits.replace(/^0+/,'');
      if(clean.length >= 12) return;
      digits = digits + String(d);
      applyFormatted(formatBRLFromDigits(digits));
    }

    function handleBackspace(){
      if(isAllSelected()){
        applyFormatted(formatBRLFromDigits('0'));
        return;
      }
      var digits = digitsFromEl();
      digits = digits.slice(0, -1);
      if(!digits) digits = '0';
      applyFormatted(formatBRLFromDigits(digits));
    }

    function handleDelete(){
      // Pix-style: delete behaves like backspace (remove last digit)
      handleBackspace();
    }

    el.addEventListener('focus', function(){
      // normalize any prefilled value (e.g. "150,5" from app) to canonical
      var cur = el.value;
      var norm = normalizeExistingValue(cur);
      if(cur !== norm){
        applyFormatted(norm);
      } else {
        setTimeout(caretEnd, 0);
      }
    });

    // Primary handler: beforeinput (works well on modern browsers/mobile)
    el.addEventListener('beforeinput', function(e){
      if(el.dataset.ffMasking === '1') return;
      var t = e.inputType || '';
      var data = e.data;
      // Allow undo/redo to just be reformatted after
      if(t === 'historyUndo' || t === 'historyRedo') return;
      if(t === 'insertText' || t === 'insertCompositionText'){
        if(data && /^[0-9]$/.test(data)){
          e.preventDefault();
          el.dataset.ffMasking = '1';
          try{ handleDigit(data); } finally { el.dataset.ffMasking = '0'; }
          return;
        }
        // block commas/dots/letters (comma is automatic)
        if(data){
          e.preventDefault();
          return;
        }
      }
      if(t === 'deleteContentBackward'){
        e.preventDefault();
        el.dataset.ffMasking = '1';
        try{ handleBackspace(); } finally { el.dataset.ffMasking = '0'; }
        return;
      }
      if(t === 'deleteContentForward' || t === 'deleteByCut' || t === 'deleteWordBackward' || t === 'deleteWordForward'){
        e.preventDefault();
        el.dataset.ffMasking = '1';
        try{ handleDelete(); } finally { el.dataset.ffMasking = '0'; }
        return;
      }
      if(t === 'insertFromPaste' || t === 'insertFromDrop'){
        // let paste handler deal with it
        return;
      }
      // block other insert types that could break format
      if(/^insert/.test(t)){
        e.preventDefault();
      }
    });

    // Fallback for browsers without reliable beforeinput on number-like input
    el.addEventListener('keydown', function(e){
      if(el.dataset.ffMasking === '1') return;
      if(e.ctrlKey || e.metaKey || e.altKey) return;
      var k = e.key;
      if(k === 'Tab' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End' || k === 'Enter' || k === 'Escape') return;
      // Some mobile browsers don't fire beforeinput reliably; handle here too.
      if(/^[0-9]$/.test(k)){
        // If beforeinput will handle it, avoid double. Feature-detect by checking if InputEvent is supported.
        // We'll rely on beforeinput when available and only use keydown as fallback when beforeinput didn't prevent.
        // To be safe: preventDefault here and handle, but mark to avoid double on beforeinput path.
        // Actually safest cross-browser: handle in keydown and also guard in beforeinput.
        e.preventDefault();
        el.dataset.ffMasking = '1';
        try{ handleDigit(k); } finally { el.dataset.ffMasking = '0'; }
        return;
      }
      if(k === 'Backspace'){
        e.preventDefault();
        el.dataset.ffMasking = '1';
        try{ handleBackspace(); } finally { el.dataset.ffMasking = '0'; }
        return;
      }
      if(k === 'Delete'){
        e.preventDefault();
        el.dataset.ffMasking = '1';
        try{ handleDelete(); } finally { el.dataset.ffMasking = '0'; }
        return;
      }
      // block comma/dot/letters because comma is automatic
      if(k.length === 1){
        e.preventDefault();
      }
    });

    // Safety net: if something else changes the value (autofill, React weirdness), reformat.
    el.addEventListener('input', function(){
      if(el.dataset.ffMasking === '1') return;
      var raw = el.value;
      var norm = normalizeExistingValue(raw);
      if(raw !== norm){
        el.dataset.ffMasking = '1';
        try{ applyFormatted(norm); } finally { el.dataset.ffMasking = '0'; }
      } else {
        caretEnd();
      }
    });

    el.addEventListener('paste', function(e){
      e.preventDefault();
      if(el.dataset.ffMasking === '1') return;
      var text = (e.clipboardData && e.clipboardData.getData('text')) || '';
      var digits = onlyDigits(text);
      // If pasted value looks like a decimal money (has separator), normalize as money.
      var norm;
      if(/[,.]/.test(text)){
        norm = normalizeExistingValue(text);
      } else {
        // Treat as cents digits (Pix-style). If empty, keep 0,00.
        norm = formatBRLFromDigits(digits || '0');
      }
      el.dataset.ffMasking = '1';
      try{ applyFormatted(norm); } finally { el.dataset.ffMasking = '0'; }
    });

    // Initial normalize (for prefilled edit values). Dispatch so React state stays in sync.
    if(el.value && String(el.value).trim() !== ''){
      var initialNorm = normalizeExistingValue(el.value);
      if(el.value !== initialNorm){
        setNativeValue(el, initialNorm);
      }
    }
  }

  function scan(root){
    (root || document).querySelectorAll('input').forEach(enhanceMoneyInput);
  }

  function injectStyles(){
    if(document.getElementById('ff-ux-styles')) return;
    var st = document.createElement('style');
    st.id = 'ff-ux-styles';
    st.textContent = `
      /* FinanceFlow UX: prettier add transaction/value */
      input[data-ff-money="1"]{
        font-variant-numeric: tabular-nums;
        font-size: 28px !important;
        font-weight: 800 !important;
        letter-spacing: -0.02em;
        padding: 14px 16px !important;
        border-radius: 16px !important;
        border: 1.5px solid #c9d8ea !important;
        background: linear-gradient(180deg,#ffffff,#f7faff) !important;
        color: #1f3657 !important;
        box-shadow: 0 6px 16px rgba(29,53,87,.04);
        transition: border-color .18s ease, box-shadow .18s ease, transform .18s ease;
      }
      input[data-ff-money="1"]:focus{
        outline: none !important;
        border-color: #4a6fa5 !important;
        box-shadow: 0 0 0 4px rgba(74,111,165,.10), 0 10px 24px rgba(29,53,87,.06) !important;
      }
      .dark input[data-ff-money="1"]{
        border-color: #334a6a !important;
        background: linear-gradient(180deg,#132033,#0f1a2b) !important;
        color: #e8f0fb !important;
        box-shadow: 0 8px 20px rgba(0,0,0,.18);
      }
      .dark input[data-ff-money="1"]:focus{
        border-color: #6f97cf !important;
        box-shadow: 0 0 0 4px rgba(111,151,207,.14), 0 10px 24px rgba(0,0,0,.2) !important;
      }
      /* amount prefix helper */
      .ff-money-prefix-wrap{position:relative;display:block}
      .ff-money-prefix-wrap::before{content:'R

  function addPrefixWraps(){
    document.querySelectorAll('input[data-ff-money="1"]').forEach(function(el){
      if(el.parentElement && el.parentElement.classList.contains('ff-money-prefix-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'ff-money-prefix-wrap';
      el.parentNode.insertBefore(wrap, el);
      wrap.appendChild(el);
    });
  }

  function markTxModal(){
    document.querySelectorAll('div,form,section').forEach(function(el){
      var t = (el.textContent||'');
      if((/Nova receita|Nova despesa|Adicionar receita|Adicionar despesa/i.test(t)) && el.querySelector('input')){
        var modal = el.closest('.fixed') || el.closest('[role="dialog"]') || el;
        if(modal && modal.classList) modal.classList.add('ff-tx-modal');
      }
    });
  }

  function tick(){
    scan(document);
    addPrefixWraps();
    markTxModal();
  }

  function init(){
    injectStyles();
    tick();
    var obs = new MutationObserver(function(){ tick(); });
    obs.observe(document.documentElement, {childList:true, subtree:true});
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
;position:absolute;left:16px;top:50%;transform:translateY(-50%);font-size:14px;font-weight:800;color:#6b84a5;pointer-events:none;z-index:2;line-height:1}
      .dark .ff-money-prefix-wrap::before{color:#8fa8c7}
      .ff-money-prefix-wrap input[data-ff-money="1"]{padding-left:46px !important;width:100%}
      /* fix recurring row visual bug (dark/white box) */
      .ff-tx-modal label.cursor-pointer{border-radius:14px !important;}
      .dark .ff-tx-modal label.cursor-pointer{background:rgba(30,41,59,.55) !important; border-color:#334155 !important; color:#e2e8f0 !important;}
      .dark .ff-tx-modal label.cursor-pointer span{color:#e2e8f0 !important;}
    `;
    document.head.appendChild(st);
  }

  function addPrefixWraps(){
    document.querySelectorAll('input[data-ff-money="1"]').forEach(function(el){
      if(el.parentElement && el.parentElement.classList.contains('ff-money-prefix-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'ff-money-prefix-wrap';
      el.parentNode.insertBefore(wrap, el);
      wrap.appendChild(el);
    });
  }

  function markTxModal(){
    document.querySelectorAll('div,form,section').forEach(function(el){
      var t = (el.textContent||'');
      if((/Nova receita|Nova despesa|Adicionar receita|Adicionar despesa/i.test(t)) && el.querySelector('input')){
        var modal = el.closest('.fixed') || el.closest('[role="dialog"]') || el;
        if(modal && modal.classList) modal.classList.add('ff-tx-modal');
      }
    });
  }

  function tick(){
    scan(document);
    addPrefixWraps();
    markTxModal();
  }

  function init(){
    injectStyles();
    tick();
    var obs = new MutationObserver(function(){ tick(); });
    obs.observe(document.documentElement, {childList:true, subtree:true});
  }

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
