/* page/index.js · 页面入口：注册模块就绪状态，不改动任何既有启动流程 */
(function (W, D) {
  'use strict';
  function boot() {
    try { if (W.YWRouter) W.YWRouter.init(); } catch (e) {}
    W.YWPage = {
      ready: true,
      structure: 'r98',
      modules: {
        helper: !!W.YWHelper, animate: !!W.YWAnimate, router: !!W.YWRouter,
        modal: !!W.YWModal, exitAction: !!W.YWExitAction
      },
      info: function () {
        return { ready: true, structure: 'r98', router: W.YWRouter ? W.YWRouter.state() : null };
      }
    };
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})(window, document);
