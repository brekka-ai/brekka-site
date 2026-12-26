/* Brekka — language switching (English, 繁體中文, Tiếng Việt, ไทย).

   English is the page as written in the HTML, so the site reads normally if
   this file or a language file fails to load. A translation is a lookup from
   the English text of one element to its text in another language, kept in
   i18n/<code>.js. Anything without an entry stays in English.

   How a string is keyed. Each translatable element (a heading, paragraph, list
   item, table cell, link…) is one unit. Its key is its text with every child
   element replaced by a numbered tag:

     <p>Or write to <a href="…">hello@brekka.ai</a></p>
       →  "Or write to <1>hello@brekka.ai</1>"

   The translation uses the same numbered tags. The original child elements are
   moved into place, never copied, so their attributes and event handlers stay.

   To list every key on a page, open it with ?i18n-keys in the address. */
(function () {
  'use strict';

  var LANGS = [
    { code: 'en', label: 'English' },
    { code: 'zh-Hant', label: '繁體中文' },
    { code: 'vi', label: 'Tiếng Việt' },
    { code: 'th', label: 'ไทย' }
  ];
  var STORAGE_KEY = 'brekka-lang';
  var BLOCK = 'h1,h2,h3,h4,p,li,dt,dd,th,td,figcaption,text,title,desc';
  var LOOSE = 'a,button,address span';

  var root = document.documentElement;
  var store = window.BREKKA_I18N = window.BREKKA_I18N || {};
  var units = null;
  var labels = null;
  var current = 'en';
  var selects = [];

  function supported(code) {
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].code === code) return true;
    return false;
  }

  function fromBrowser() {
    var list = navigator.languages || [navigator.language || ''];
    for (var i = 0; i < list.length; i++) {
      var tag = String(list[i]).toLowerCase();
      if (tag.indexOf('zh') === 0) return 'zh-Hant';
      if (tag.indexOf('vi') === 0) return 'vi';
      if (tag.indexOf('th') === 0) return 'th';
      if (tag.indexOf('en') === 0) return 'en';
    }
    return 'en';
  }

  // Order: ?lang= in the address, then the saved choice, then the browser.
  function initial() {
    var match = /[?&]lang=([^&#]+)/.exec(location.search);
    if (match && supported(decodeURIComponent(match[1]))) return decodeURIComponent(match[1]);
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved && supported(saved)) return saved;
    } catch (e) { /* storage unavailable */ }
    return fromBrowser();
  }

  // ---- Units ----

  function serialize(el, unit) {
    var out = '';
    for (var node = el.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 3) {
        out += node.nodeValue;
      } else if (node.nodeType === 1) {
        var n = unit.parts.push(node);
        out += '<' + n + '>' + serialize(node, unit) + '</' + n + '>';
      }
    }
    return out;
  }

  // Rebuild a unit from a keyed string, moving its original child elements.
  function render(unit, text) {
    var i;
    for (i = 0; i < unit.parts.length; i++) unit.parts[i].textContent = '';
    unit.el.textContent = '';
    var stack = [unit.el];
    var re = /<(\/?)(\d+)>/g;
    var last = 0;
    var m;
    function addText(s) {
      if (s) stack[stack.length - 1].appendChild(document.createTextNode(s));
    }
    while ((m = re.exec(text))) {
      addText(text.slice(last, m.index));
      last = re.lastIndex;
      if (m[1]) {
        if (stack.length > 1) stack.pop();
      } else {
        var part = unit.parts[Number(m[2]) - 1];
        if (part) {
          stack[stack.length - 1].appendChild(part);
          stack.push(part);
        }
      }
    }
    addText(text.slice(last));
  }

  function collect() {
    units = [];
    labels = [];
    var seen = [];
    function add(el) {
      if (el.closest('[translate="no"]') || el.closest('.lang') || el.querySelector('.lang')) return;
      if (!/\S/.test(el.textContent)) return;
      var unit = { el: el, parts: [] };
      unit.key = serialize(el, unit).replace(/\s+/g, ' ').replace(/^ | $/g, '');
      units.push(unit);
      seen.push(el);
    }
    var i;
    var blocks = document.querySelectorAll(BLOCK);
    for (i = 0; i < blocks.length; i++) {
      if (!blocks[i].querySelector(BLOCK)) add(blocks[i]);
    }
    var loose = document.querySelectorAll(LOOSE);
    for (i = 0; i < loose.length; i++) {
      if (!loose[i].closest(BLOCK) && !loose[i].querySelector(BLOCK)) add(loose[i]);
    }
    var labelled = document.querySelectorAll('[aria-label]');
    for (i = 0; i < labelled.length; i++) {
      if (labelled[i].closest('.lang')) continue;
      labels.push({ el: labelled[i], key: labelled[i].getAttribute('aria-label') });
    }
  }

  function apply(code) {
    if (!units) return;
    var dict = code === 'en' ? {} : (store[code] || {});
    var i;
    for (i = 0; i < units.length; i++) {
      render(units[i], dict[units[i].key] || units[i].key);
    }
    for (i = 0; i < labels.length; i++) {
      labels[i].el.setAttribute('aria-label', dict[labels[i].key] || labels[i].key);
    }
    root.lang = code;
    current = code;
    for (i = 0; i < selects.length; i++) selects[i].value = code;
  }

  // ---- Loading ----

  var loading = {};
  function load(code, done) {
    if (code === 'en' || store[code]) { done(); return; }
    if (loading[code]) { loading[code].push(done); return; }
    loading[code] = [done];
    var script = document.createElement('script');
    script.src = 'i18n/' + code + '.js';
    script.onload = script.onerror = function () {
      var waiting = loading[code];
      delete loading[code];
      for (var i = 0; i < waiting.length; i++) waiting[i]();
    };
    document.head.appendChild(script);
  }

  function setLang(code, remember) {
    if (!supported(code)) return;
    if (remember) {
      try { localStorage.setItem(STORAGE_KEY, code); } catch (e) { /* ignore */ }
    }
    load(code, function () {
      apply(code);
      root.classList.remove('i18n-pending');
    });
  }

  // ---- Picker: one in the navigation, one in the footer ----

  function picker() {
    var label = document.createElement('label');
    label.className = 'lang';
    var name = document.createElement('span');
    name.className = 'visually-hidden';
    name.textContent = 'Language';
    var select = document.createElement('select');
    for (var i = 0; i < LANGS.length; i++) {
      var option = document.createElement('option');
      option.value = LANGS[i].code;
      option.textContent = LANGS[i].label;
      option.lang = LANGS[i].code;
      select.appendChild(option);
    }
    select.value = current;
    select.addEventListener('change', function () { setLang(select.value, true); });
    selects.push(select);
    label.appendChild(name);
    label.appendChild(select);
    return label;
  }

  function addPickers() {
    var cta = document.querySelector('.site-nav .nav-cta');
    if (cta) {
      var item = document.createElement('li');
      item.className = 'nav-lang';
      item.appendChild(picker());
      cta.parentNode.insertBefore(item, cta);
    }
    var footer = document.querySelector('.footer-contact');
    if (footer) footer.appendChild(picker());
  }

  // ---- Start ----

  var wanted = initial();
  current = wanted;

  // Only for a non-English start: keep the English text from flashing while the
  // language file loads. The class is always removed, on success, on failure,
  // and after a short wait if neither has happened.
  if (wanted !== 'en') {
    root.classList.add('i18n-pending');
    setTimeout(function () { root.classList.remove('i18n-pending'); }, 1500);
    load(wanted, function () {});
  }

  function start() {
    addPickers();
    collect();
    if (/[?&]i18n-keys\b/.test(location.search)) {
      var keys = [];
      var i;
      for (i = 0; i < units.length; i++) keys.push(units[i].key);
      for (i = 0; i < labels.length; i++) keys.push(labels[i].key);
      var pre = document.createElement('pre');
      pre.id = 'i18n-keys';
      pre.textContent = JSON.stringify(keys, null, 1);
      document.body.textContent = '';
      document.body.appendChild(pre);
      return;
    }
    if (wanted !== 'en') setLang(wanted, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
