/* router.js · 单页路由 / 页面切换控制（薄封装现有 openApp / closeApp，不覆盖它们） */
(function (W, D) {
  'use strict';
  var R = {
    bootAt: Date.now(),
    init: function () { R.bootAt = Date.now(); return R.state(); },
    state: function () {
      var a = D.querySelector('.app-overlay.active');
      return { active: a ? a.id.replace(/Overlay$/, '') : null, bootAt: R.bootAt };
    },
    active: function () { return R.state().active; },
    open: function (id) { if (typeof W.openApp === 'function') return W.openApp(id); },
    close: function (id) { if (typeof W.closeApp === 'function') return W.closeApp(id || R.active()); },
    back: function () { var a = R.active(); if (a) R.close(a); return a; }
  };
  W.YWRouter = R;
})(window, document);
