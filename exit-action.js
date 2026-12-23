/* exit-action.js · 退出按钮 / 退场动画触发逻辑 + 通知中心上滑退出（原 R97 内联逻辑） */

/* R97 · 通知中心「往上滑退出」：与真·上滑解锁同一套跟手逻辑。
   纯事件监听，无观察器、无常驻定时器、静止零工作。
   节点由 mountNC() 动态创建 → 全部走 document capture 委托。 */
(function () {
  'use strict';
  var D = document, W = window;
  function nc() { return D.getElementById('notificationCenter'); }
  function sheet() { var n = nc(); return n ? n.querySelector('.yw-nc-sheet') : null; }
  function mask() { var n = nc(); return n ? n.querySelector('.yw-nc-mask') : null; }
  function threshold() { return Math.max(88, Math.round(W.innerHeight * 0.16)); }

  var st = null, origClose = null;

  /* 旧的两处 touchmove 监听（bindNCSwipeClose / mountNC）会在上滑 60~70px 时
     直接调 closeNotificationCenter()，把跟手动画打断。包装一层：手势进行中
     不让它们关；手势自己完成后调 origClose() 真正关闭。 */
  function patchClose() {
    var f = W.closeNotificationCenter;
    if (typeof f !== 'function' || f.__r97) return;
    var wrapped = function () {
      var n = nc();
      if (n && (n.classList.contains('yw97-dragging') || n.classList.contains('yw97-unlocking'))) return;
      return f.apply(this, arguments);
    };
    wrapped.__r97 = true;
    W.closeNotificationCenter = wrapped;
    origClose = f;
  }
  /* 主脚本 4.6MB 分段解析，多处一次性尝试，确保盖在最终赋值上 */
  [0, 300, 900, 1800, 3600].forEach(function (d) { setTimeout(patchClose, d); });
  try { D.addEventListener('DOMContentLoaded', patchClose, { once: true }); } catch (e) {}

  /* R107 · 跟手期改写「合成器属性」而不是 CSS 自定义属性。
     旧版每帧往 .yw-nc-sheet / .yw-nc-mask 写 3 个 --yw97-* 变量，
     自定义属性写在父节点上会让整棵通知子树重算样式（实测 3 轮上滑
     136 次 Recalc、43fps），且 R97 的 pointer 链与 R103 的 touch 链
     各写一遍 → 每个 move 重复 6 次，还唤醒 4 个 body 级巡检 MO。
     现在直接写行内 transform / opacity（合成器属性，不触发子树重算），
     并用全局签名把双链合并成一次；短滑移除行内后由原有
     .28s transition 自然回弹，手感完全不变。 */
  function clearVars() {
    var sh = sheet(), mk = mask();
    if (sh) {
      sh.style.removeProperty('transform'); sh.style.removeProperty('opacity');
      sh.style.removeProperty('--yw97-dy'); sh.style.removeProperty('--yw97-op');
    }
    if (mk) {
      mk.style.removeProperty('opacity'); mk.style.removeProperty('--yw97-mask');
    }
    W.__YW107_NC_LAST = null;
  }
  function setVars(dy) {
    var sig = Math.round(dy);
    if (W.__YW107_NC_LAST === sig) return;   /* 双链去重 */
    W.__YW107_NC_LAST = sig;
    var sh = sheet(), mk = mask();
    var pr = Math.min(1, -dy / threshold());
    if (sh) {
      sh.style.setProperty('transform', 'translate3d(0,' + dy.toFixed(1) + 'px,0)', 'important');
      sh.style.setProperty('opacity', String(1 - pr * 0.5), 'important');
    }
    if (mk) mk.style.setProperty('opacity', String(1 - pr * 0.65), 'important');
  }

  D.addEventListener('pointerdown', function (e) {
    var n = nc();
    if (!n || !n.classList.contains('active')) return;
    if (e.target && e.target.closest && e.target.closest('.yw-nc-close')) return;
    st = { x: e.clientX, y: e.clientY, dy: 0, taken: false };
  }, { capture: true, passive: true });

  D.addEventListener('pointermove', function (e) {
    if (!st) return;
    var n = nc();
    if (!n || !n.classList.contains('active')) return;
    var dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.taken) {
      /* 只认「向上 + 纵向占优」；横向留给 R91 的左右滑删除 */
      if (dy >= 0 || Math.abs(dy) < 4 || Math.abs(dy) < Math.abs(dx) * 1.2) return;
      /* 列表还能继续滚就不接管，滚到底 / 空状态才接管 */
      var list = e.target && e.target.closest ? e.target.closest('.yw-nc-list') : null;
      if (list && list.scrollHeight > list.clientHeight + 2) {
        if (list.scrollTop + list.clientHeight < list.scrollHeight - 2) return;
      }
      st.taken = true;
      n.classList.add('yw97-dragging');
    }
    var d = Math.min(0, dy);
    st.dy = d;
    setVars(d);
    if (e.cancelable) e.preventDefault();
  }, { capture: true, passive: false });

  /* 双保险：手势已接管时，别让旧 touchmove 监听收到事件 */
  D.addEventListener('touchmove', function (e) {
    if (st && st.taken) e.stopPropagation();
  }, { capture: true, passive: true });

  var done = false;
  function end(ext) {
    /* R103 · legacy touch 链把跟手状态传进来，复用同一套 origClose 收尾；
       同时幂等，避免 pointerup 与 touchend 各跑一次把通知关两遍。 */
    /* end 同时是 pointerup 的事件监听器：事件对象会被当成第一个参数传进来，
       必须只接受带 taken/dy 的状态对象，否则会把 st 覆盖成 PointerEvent。 */
    if (ext && typeof ext.taken === 'boolean' && typeof ext.dy === 'number') st = ext;
    if (!st) return;
    var s = st; st = null;
    var n = nc();
    if (!n || !s.taken) return;
    /* R103 · 幂等只保护「关闭动作」，不能放在函数开头：
       否则短滑 / 横向滑会被上一次的 420ms 冷却吞掉，class 残留不清。*/
    n.classList.remove('yw97-dragging');
    if (-s.dy >= threshold()) {
      if (done) return;
      done = true;
      setTimeout(function () { done = false; }, 420);
      /* 与锁屏一致：保持位移 → -75vh + opacity 0 → 0.2s 后真正关闭 */
      n.classList.add('yw97-unlocking');
      var sh = sheet(), mk = mask();
      W.__YW107_NC_LAST = null;
      if (sh) {
        sh.style.setProperty('transform', 'translate3d(0,-' + Math.round(W.innerHeight * 0.75) + 'px,0)', 'important');
        sh.style.setProperty('opacity', '0', 'important');
      }
      if (mk) mk.style.setProperty('opacity', '0', 'important');
      setTimeout(function () {
        try { if (origClose) origClose(); else { var c = nc(); if (c) c.classList.remove('active'); } } catch (err) {}
        n.classList.add('yw97-closing');
        n.classList.remove('yw97-unlocking');
        clearVars();
        setTimeout(function () { n.classList.remove('yw97-closing'); }, 300);
      }, 200);
    } else {
      /* 短滑：清变量 → R92 自带 transition 自然回弹到 0 / opacity 1 */
      clearVars();
    }
  }
  D.addEventListener('pointerup', end, { capture: true, passive: true });
  D.addEventListener('pointercancel', end, { capture: true, passive: true });
  W.__yw97NcEnd = end;   /* R103 · legacy touch 兜底复用同一套收尾逻辑 */
  W.__yw97NcOrigClose = function () { return origClose || W.closeNotificationCenter; };

  /* ★ 隐藏真 bug：历史 R43/R45 给 .app-overlay 写了多条
     transform:none!important / opacity:1!important / animation:none!important
     的「静止锁」，后续副本把 :not(.yw50-leaving) 弄丢了。
     CSS 动画的级联层在 author !important 之下 → 退出动画一直被压住，
     真机上其实一直是「瞬间消失」，连 R64 收进图标也没真正跑过。
     这里只改这些规则的 selector，让 leaving 元素豁免；
     不动任何声明、不新增观察器、无常驻定时器。 */
  /* R120 · 该函数被 [0,300,900,1800,3600] + DCL + 每次 openApp 反复调用，
     每次全量扫所有样式表规则。签名没变就跳过；签名在「改完 selectorText 之后」
     重算，避免自己改动把自己判成变化。 */
  var _ulSig = '';
  function ulSig() {
    var sh = D.styleSheets, sig = '';
    for (var i = 0; i < sh.length; i++) {
      var len = 0;
      try { var sheet = sh[i]; len = (sheet.ownerNode && sheet.ownerNode.textContent) ? sheet.ownerNode.textContent.length : sheet.cssRules.length; } catch (e) {}
      sig += len + ',';
    }
    return sig;
  }
  function unlockLeaving() {
    var sig = ulSig();
    if (sig === _ulSig) return 0;
    var n = 0;
    for (var i = 0; i < D.styleSheets.length; i++) {
      var rs; try { rs = D.styleSheets[i].cssRules; } catch (e) { continue; }
      if (!rs) continue;
      for (var j = 0; j < rs.length; j++) {
        var r = rs[j];
        if (!r.selectorText || !r.style) continue;
        var sel = r.selectorText;
        if (sel.indexOf('.app-overlay') < 0 || sel.indexOf('yw50-leaving') >= 0) continue;
        var locked =
          r.style.getPropertyPriority('transform') === 'important' ||
          r.style.getPropertyPriority('opacity') === 'important' ||
          r.style.getPropertyPriority('animation') === 'important' ||
          r.style.getPropertyPriority('animation-name') === 'important';
        if (!locked) continue;
        try {
          r.selectorText = sel.split(',').map(function (s) {
            return s.trim() + ':not(.yw50-leaving)';
          }).join(',');
          n++;
        } catch (e) {}
      }
    }
    _ulSig = ulSig();
    return n;
  }
  /* R133 · 5 次阶梯减到 3 次：签名缓存已保证幂等，启动期少两次全量样式表扫描 */
[0, 900, 3600].forEach(function (d) { setTimeout(unlockLeaving, d); });
  try { D.addEventListener('DOMContentLoaded', unlockLeaving, { once: true }); } catch (e) {}
  try {
    if (typeof W.openApp === 'function' && !W.openApp.__r97) {
      var oa = W.openApp;
      W.openApp = function () { try { unlockLeaving(); } catch (e) {} return oa.apply(this, arguments); };
      W.openApp.__r97 = true;
    }
  } catch (e) {}

  /* 供验收用的一次性自检入口，不挂任何常驻逻辑 */
  W.YWR97 = {
    state: function () {
      var n = nc(), sh = sheet();
      return {
        exists: !!n,
        active: n ? n.classList.contains('active') : null,
        dragging: n ? n.classList.contains('yw97-dragging') : null,
        unlocking: n ? n.classList.contains('yw97-unlocking') : null,
        dy: sh ? (sh.style.transform || '') : null,
        op: sh ? (sh.style.opacity || '') : null,
        patched: !!(W.closeNotificationCenter && W.closeNotificationCenter.__r97),
        threshold: threshold(),
        unlock: unlockLeaving
      };
    },
    patchClose: patchClose
  };
})();

/* R98 · 暴露模块别名，供 js/page/index.js 做就绪自检 */
try { window.YWExitAction = window.YWR97; } catch (e) {}


/* =====================================================================
   R102 · 退出动画统一委托（全部内置 App + 用户创建的 App）
   ---------------------------------------------------------------------
   旧链路只在 index.html 早期包装过一次 window.closeApp，而 main.js 后面
   又对 closeApp 赋过值 / 打过补丁；且包装只取 querySelector 的第一个
   .active overlay，动态注入的自定义 App（.app-overlay.uap-run）与嵌套层
   会漏掉。这里做幂等重挂 + 对所有 active 层逐个播放 + 关闭按钮兜底，
   零观察器、零常驻定时器，静止零工作。
   ===================================================================== */
(function () {
  'use strict';
  var D = document, W = window;
  function play(ov) {
    /* R106 · 不再因上次残留的 leaving class 直接 return（Safari 冻结清理定时器
       会导致退出动画从此再也不播）。每次先同步清干净再播。 */
    if (!ov) return;
    /* R107 · R50 包装已在 closeApp 之前挂好 leaving（data-yw107-pre），
       这里不能 reset 掉，否则 display 跳变会让退出动画晚 ~44ms 启动。 */
    if (!ov.hasAttribute('data-yw107-pre')) {
      try { if (W.__YW106_RESET) W.__YW106_RESET(ov); } catch (e0) {}
    }
    try { ov.setAttribute('data-yw-exit', '1'); } catch (e) {}
    if (!ov.classList.contains('yw50-leaving')) ov.classList.add('yw50-leaving');
    /* 动画结束事件优先，定时器仅兜底；不受 iOS Safari 短定时器节流影响 */
    var fired=false;
    function fin(){ if(fired)return; fired=true;
      ['animationend','webkitAnimationEnd'].forEach(function(t){ov.removeEventListener(t,h);});
      clearTimeout(tm);
      try { ov.classList.remove('yw50-leaving'); ov.removeAttribute('data-yw-exit'); } catch (e2) {}
      try { if (W.__YW106_RESET) W.__YW106_RESET(ov); } catch (e3) {}
    }
    function h(ev){ if(ev && ev.target!==ov) return; fin(); }
    ['animationend','webkitAnimationEnd'].forEach(function(t){ov.addEventListener(t,h);});
    var tm=setTimeout(fin,420);
  }
  W.__ywExitPlay = play;
  function wrapClose() {
    var f = W.closeApp;
    if (typeof f !== 'function' || f.__r102) return;
    var orig = f;
    W.closeApp = function (name) {
      var list = [].slice.call(D.querySelectorAll('.app-overlay.active, [id$="Overlay"].active')).filter(function(v,i,a){return a.indexOf(v)===i});
      if (name) {
        var byId = D.getElementById(String(name) + 'Overlay');
        if (byId && list.indexOf(byId) < 0) list.push(byId);
      }
      /* R107 · 外层包装也提前锁 display，保证所有 active 层
         （含动态创建的用户 App）都不经历 none→flex 跳变 */
      try { list.forEach(function (ov) {
        if (!ov.hasAttribute('data-yw107-pre')) {
          try { if (W.__YW106_RESET) W.__YW106_RESET(ov); } catch (e1) {}
          try { ov.classList.add('yw50-leaving'); ov.setAttribute('data-yw107-pre','1'); } catch (e2) {}
        }
      }); } catch (e3) {}
      var r = orig.apply(this, arguments);
      try { list.forEach(play); } catch (e) {}
      return r;
    };
    W.closeApp.__r102 = true;
  }
  [0, 300, 900, 1800, 3600].forEach(function (d) { setTimeout(wrapClose, d); });
  try { D.addEventListener('DOMContentLoaded', wrapClose, { once: true }); } catch (e) {}
  try { W.addEventListener('load', wrapClose, { once: true }); } catch (e) {}

  /* 不走 window.closeApp 的关闭路径（直接 remove active / 自有关闭函数）：
     capture 阶段记下当时所有 active 层，事件后补一次动画。 */
  D.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (!t.closest('[data-close],[data-uap="close"],.uap-close,.app-header .back,#homeIndicator')) return;
    var list = [].slice.call(D.querySelectorAll('.app-overlay.active, [id$="Overlay"].active')).filter(function(v,i,a){return a.indexOf(v)===i});
    if (!list.length) return;
    setTimeout(function () {
      list.forEach(function (ov) { if (!ov.classList.contains('active')) play(ov); });
    }, 0);
  }, { capture: true, passive: true });
})();


/* =====================================================================
   R103 · 通知中心上滑：legacy touch 兜底（真机 WebView 必走这条）
   ---------------------------------------------------------------------
   R97 只有 pointer 监听，而 Android Chrome 会把 .yw-nc-sheet 上的垂直
   拖动交给浏览器滚动 → pointercancel → 跟手动画收不到 move，旧监听在
   60px 时直接 closeNotificationCenter()，表现就是「滑了、瞬间没了」。
   这里与锁屏 R102 同款：touchstart/move/end 驱动同一组 --yw97-dy 变量，
   move 里 preventDefault 抢回手势；短滑回弹、过阈值播 -75vh 淡出。
   ===================================================================== */
(function () {
  'use strict';
  var D = document, W = window;
  function nc() { return D.getElementById('notificationCenter'); }
  function sheet() { var n = nc(); return n ? n.querySelector('.yw-nc-sheet') : null; }
  function mask() { var n = nc(); return n ? n.querySelector('.yw-nc-mask') : null; }
  function threshold() { return Math.max(88, Math.round(W.innerHeight * 0.16)); }
  function setVars(dy) {   /* R107 · 与 R97 共用签名去重 + 合成器属性 */
    var sig = Math.round(dy);
    if (W.__YW107_NC_LAST === sig) return;
    W.__YW107_NC_LAST = sig;
    var sh = sheet(), mk = mask(), pr = Math.min(1, -dy / threshold());
    if (sh) {
      sh.style.setProperty('transform', 'translate3d(0,' + dy.toFixed(1) + 'px,0)', 'important');
      sh.style.setProperty('opacity', String(1 - pr * 0.5), 'important');
    }
    if (mk) mk.style.setProperty('opacity', String(1 - pr * 0.65), 'important');
  }
  var t = null;
  D.addEventListener('touchstart', function (e) {
    var n = nc();
    if (!n || !n.classList.contains('active')) return;
    if (!e.touches || !e.touches[0]) return;
    if (e.target && e.target.closest && e.target.closest('.yw-nc-close')) return;
    t = { x: e.touches[0].clientX, y: e.touches[0].clientY, dy: 0, taken: false };
  }, { capture: true, passive: true });
  D.addEventListener('touchmove', function (e) {
    if (!t) return;
    var n = nc();
    if (!n || !n.classList.contains('active') || !e.touches || !e.touches[0]) return;
    var dx = e.touches[0].clientX - t.x, dy = e.touches[0].clientY - t.y;
    if (!t.taken) {
      if (dy >= 0 || Math.abs(dy) < 4 || Math.abs(dy) < Math.abs(dx) * 1.2) return;
      var list = e.target && e.target.closest ? e.target.closest('.yw-nc-list') : null;
      if (list && list.scrollHeight > list.clientHeight + 2) {
        if (list.scrollTop + list.clientHeight < list.scrollHeight - 2) return;
      }
      t.taken = true;
      n.classList.add('yw97-dragging');   /* R97 的 patchClose 靠这个类挡住旧的瞬间关 */
    }
    var d = Math.min(0, dy);
    t.dy = d;
    setVars(d);
    if (e.cancelable) e.preventDefault();
  }, { capture: true, passive: false });
  function endTouch() {
    if (!t) return;
    var s = t; t = null;
    var n = nc();
    if (!n || !s.taken) return;
    /* 状态已在 touchmove 写入 --yw97-dy；这里交给 R97 的 end()：
       它会用 origClose 真正关闭，不会被 patchClose 的 dragging 守卫拦住。 */
    try { if (W.__yw97NcEnd) W.__yw97NcEnd(s); } catch (err) {}
  }
  D.addEventListener('touchend', endTouch, { capture: true, passive: true });
  D.addEventListener('touchcancel', endTouch, { capture: true, passive: true });
})();
