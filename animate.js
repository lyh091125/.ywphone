/* animate.js · 动画辅助：等待动画结束回调 / 下一帧 / 延时 */
(function (W, D) {
  'use strict';
  var raf = W.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
  W.YWAnimate = {
    nextFrame: function (fn) { return raf.call(W, fn); },
    after: function (ms, cb) { return setTimeout(cb, Math.max(0, ms | 0)); },
    wait: function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); },
    /* 监听 animationend，并带超时兜底（transition 不触发时也能完成） */
    once: function (el, cb, fallbackMs) {
      if (!el) { if (cb) cb(null); return function () {}; }
      var done = false, timer = null;
      function finish(ev) {
        if (done) return;
        if (ev && ev.target && ev.target !== el) return;
        done = true;
        try { el.removeEventListener('animationend', finish); } catch (e) {}
        if (timer) clearTimeout(timer);
        if (cb) cb(ev || null);
      }
      try { el.addEventListener('animationend', finish); } catch (e) {}
      timer = setTimeout(function () { finish(null); }, Math.max(16, fallbackMs || 400));
      return finish;
    }
  };
})(window, document);
