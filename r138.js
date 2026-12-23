/* =====================================================================
   v2.74 · R138 运行时模块
   ① 性能模式（全局关闭全部动画动效）  ② 后台保活  ③ 锁屏界面回显（整合进「安全与解锁」子页）
   ④ 聊天 App 气泡入场（v2.77 已按反馈删除）
   原则：不新增高频 rAF / 定时器 / 全量 DOM 扫描；所有开关幂等、可持久化。
   ===================================================================== */
(function () {
  'use strict';
  var H = document.documentElement;
  var AC = window.AutoCache;

  function L(k, d) {
    try { if (AC && AC.load) { var v = AC.load(k, d); return v == null ? d : v; } } catch (e) {}
    try { var r = localStorage.getItem('yw_' + k); return r == null ? d : JSON.parse(r); } catch (e) { return d; }
  }
  function S(k, v) {
    try { if (AC && AC.save) { AC.save(k, v); if (AC.scheduleSave) AC.scheduleSave(); return; } } catch (e) {}
    try { localStorage.setItem('yw_' + k, JSON.stringify(v)); } catch (e) {}
  }
  function toast(t) { try { window.showToast && window.showToast(t); } catch (e) {} }
  function setSw(id, on) { var e = document.getElementById(id); if (e) e.classList.toggle('on', !!on); }

  /* ================= ① 性能模式 ================= */
  var perf = L('ywPerfMode', false) === true;
  function applyPerf() {
    H.classList.toggle('yw-perf-mode', perf);
    window.__ywPerfMode = perf;
    /* v2.69 · 通知全站 JS 动画循环（音乐声纹带等）立即停 / 恢复 */
    try { window.dispatchEvent(new CustomEvent('ywperfmodechange', { detail: { perf: perf } })); } catch (e) {}
  }
  window.togglePerfMode = function () {
    perf = !perf; S('ywPerfMode', perf); applyPerf(); syncUI();
    toast(perf ? '性能模式已开启 · 已关闭全部动画动效' : '性能模式已关闭 · 恢复系统动效');
  };
  window.isPerfMode = function () { return perf; };

  /* ================= ② 后台保活 =================
     诚实边界：网页 / WebView 无法保证真正常驻后台，系统仍可能回收。
     这里做三件低开销的事：Wake Lock 防息屏、切后台立刻落盘、
     30 秒一次极轻心跳降低被冻结概率；不新增高频巡逻，不改前台帧率。 */
  var keep = L('ywKeepAlive', false) === true;
  var wakeLock = null, pulseTimer = null;

  function requestWake() {
    if (!keep || document.hidden) return;
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request('screen').then(function (w) {
          wakeLock = w;
          try { w.addEventListener && w.addEventListener('release', function () { wakeLock = null; }); } catch (e) {}
        })['catch'](function () {});
      }
    } catch (e) {}
  }
  function pulse() {
    try { localStorage.setItem('yw_keepalive_pulse', String(Date.now())); } catch (e) {}
  }
  function startKeep() {
    if (pulseTimer) return;
    /* 30s 一次，只写一个极小 key；隐藏时浏览器会节流，反而更省 */
    pulseTimer = setInterval(function () { if (keep) pulse(); }, 30000);
    document.addEventListener('visibilitychange', onVis, { passive: true });
    window.addEventListener('focus', requestWake, { passive: true });
    requestWake();
  }
  function stopKeep() {
    if (pulseTimer) { clearInterval(pulseTimer); pulseTimer = null; }
    try { if (wakeLock && wakeLock.release) wakeLock.release(); } catch (e) {}
    wakeLock = null;
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('focus', requestWake);
  }
  function onVis() {
    if (!keep) return;
    if (document.visibilityState === 'hidden') {
      /* 切后台立刻补一次全量落盘，防止最后一次输入 / 记忆丢掉 */
      try { AC && AC.saveAll && AC.saveAll(); } catch (e) {}
      pulse();
    } else {
      requestWake();
      pulse();
    }
  }
  function applyKeep() {
    if (keep) startKeep(); else stopKeep();
    window.__ywKeepAlive = keep;
  }
  window.toggleKeepAlive = function () {
    keep = !keep; S('ywKeepAlive', keep); applyKeep(); syncUI();
    toast(keep ? '后台保活已开启 · 浏览器仍可能回收页面' : '后台保活已关闭');
  };
  window.isKeepAlive = function () { return keep; };

  /* ================= ③ 锁屏界面（默认无锁屏） =================
     v2.68 · 开关已整合进「设置 → 安全与解锁 → 锁屏界面」，
     直接复用既有 skipPasscodeSwitch / toggleSkipPasscode，这里只做状态同步。 */
  window.toggleLockScreenFromHome = function () {   /* 兼容别名，供旧调用点使用 */
    try { if (typeof window.toggleSkipPasscode === 'function') window.toggleSkipPasscode(); } catch (e) {}
    setTimeout(syncUI, 0);
  };
  function lockOn() {
    if (typeof window.skipPasscode === 'boolean') return !window.skipPasscode;
    return L('skipPasscode', true) === false;
  }

  /* ================= ④ 设置页回显 ================= */
  function syncUI() {
    /* 三个开关都在现有二级页里；主页已无任何外露开关 */
    setSw('skipPasscodeSwitch', lockOn());
    setSw('ywPerfSw', perf);
    setSw('ywKeepSw', keep);
    var _lbl = function (id, on, txt) { var e = document.getElementById(id); if (e) e.setAttribute('aria-label', (on ? '已开启 · ' : '已关闭 · ') + txt); };
    _lbl('ywPerfSw', perf, '性能模式，关闭全部动画动效');
    _lbl('ywKeepSw', keep, '后台保活，切后台立即落盘');
    _lbl('skipPasscodeSwitch', lockOn(), '锁屏界面，上滑需输入密码');
  }
  window.__ywR138SyncModeUI = syncUI;

  /* openApp('settings') / openSettingsSub(子页) 时回显：只包一层，不动原有逻辑 */
  if (typeof window.openApp === 'function') {
    var _open = window.openApp;
    window.openApp = function (name) {
      var r = _open.apply(this, arguments);
      if (name === 'settings') { try { syncUI(); } catch (e) {} }
      return r;
    };
  }
  if (typeof window.openSettingsSub === 'function' && !window.openSettingsSub.__ywR138Bound) {
    var _sub = window.openSettingsSub;
    window.openSettingsSub = function (page) {
      var r = _sub.apply(this, arguments);
      try { syncUI(); } catch (e) {}
      return r;
    };
    window.openSettingsSub.__ywR138Bound = true;
  }
  /* 既有 toggleSkipPasscode 自己会切 skipPasscodeSwitch；这里再兜一次，保证两处状态一致 */
  if (typeof window.toggleSkipPasscode === 'function' && !window.toggleSkipPasscode.__ywR138Bound) {
    var _ts = window.toggleSkipPasscode;
    window.toggleSkipPasscode = function () {
      var r = _ts.apply(this, arguments);
      try { syncUI(); } catch (e) {}
      return r;
    };
    window.toggleSkipPasscode.__ywR138Bound = true;
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { try { syncUI(); } catch (e) {} }
  }, { passive: true });

  /* ================= ⑤ 聊天新消息气泡入场 · v2.77 已删除 =================
     用户反馈卡顿：整套入场标记与观察器代码移除，消息渲染本身零动画。 */
  /* ================= 启动 ================= */
  applyPerf();
  applyKeep();
  syncUI();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { syncUI(); });
  } else {
    syncUI();
  }
  [300, 1200, 3000].forEach(function (d) { setTimeout(function () { syncUI(); }, d); });
})();
