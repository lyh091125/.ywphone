/* helper.js · 通用工具：DOM / 数值 / 字符串，独立命名空间，不覆盖任何既有全局 */
(function (W, D) {
  'use strict';
  var ESC = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
  W.YWHelper = {
    $: function (id) { return D.getElementById(id); },
    q: function (sel, root) { return (root || D).querySelector(sel); },
    qa: function (sel, root) { return Array.prototype.slice.call((root || D).querySelectorAll(sel)); },
    clamp: function (v, lo, hi) { return Math.min(hi, Math.max(lo, Number(v) || 0)); },
    once: function (fn) { var done = false; return function () { if (done) return; done = true; return fn.apply(this, arguments); }; },
    escapeAttr: function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); },
    noop: function () {}
  };
})(window, document);
