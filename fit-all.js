/* =====================================================================
   R124 · 全机型适配层（iOS / 华为 / vivo / OPPO / 小米 / 三星 / 折叠屏 / 平板）
   ---------------------------------------------------------------------
   不按品牌白名单做适配：所有手机走同一套几何规则，只在「系统没给安全区」
   时按环境补一个最小兜底值。解决四件事：
   ① 顶栏被状态栏 / 刘海 / 挖孔遮住（原先只有 html.yw-ios-insets 才补 padding）
   ② iOS 右滑返回真的触发浏览器后退 → 页面回到初始态 → 卡在乱码锁屏
   ③ 乱码锁屏：时间 / 星期几为空或占位（--:--、undefined、豆腐块）
   ④ 地址栏收起 / 键盘弹起 / 横竖屏 / 折叠屏时高度错乱
   本文件必须早于 main.js 加载：返回守卫要在主脚本建立历史栈之前就位。
   ===================================================================== */
(function () {
  'use strict';
  var W = window, D = document, H = D.documentElement;
  var UA = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(UA) || (W.navigator && W.navigator.platform === 'MacIntel' && W.navigator.maxTouchPoints > 1);
  var isWV = /;\s*wv[\) ;]/.test(UA) || /(YuwanAPK|Cordova|Capacitor|Html5Plus|uni-app)/i.test(UA);
  /* R127 · APK / 混合应用最常从 assets 以 file:// 或自定义 scheme 加载。
     打包壳 UA 未必带 ; wv) 或自定标识，只认 UA 会把安全区兜底算成 0，
     Android 状态栏就压住 App 顶栏。协议判定比品牌白名单可靠。 */
  var isFileProto = /^(file|app|content|capacitor|asset):/i.test(W.location.protocol || '');
  var standalone = (W.navigator && W.navigator.standalone === true);
  try { standalone = standalone || W.matchMedia('(display-mode: standalone)').matches || W.matchMedia('(display-mode: fullscreen)').matches; } catch (e) {}
  var isEmbedded = !!(W.__YW_NATIVE_WEBVIEW__ || standalone || isWV || isFileProto || W.Android || W.JsBridge || W.YWNative);
  var isDesktopShell = /[?&]desktop=1/.test(W.location.search);

  /* ---------- ① CSS：一套规则覆盖所有品牌 ---------- */
  var css = D.createElement('style'); css.id = 'ywR124FitCss';
  css.textContent = [
    'html{ -webkit-text-size-adjust:100%!important; text-size-adjust:100%!important; }',
    /* 高度：visualViewport 实测值优先，dvh / svh / vh 逐级回退 */
    ':root{ --yw-safe-top:env(safe-area-inset-top,0px); --yw-safe-bottom:env(safe-area-inset-bottom,0px);',
    '  --yw-safe-left:env(safe-area-inset-left,0px); --yw-safe-right:env(safe-area-inset-right,0px);',
    '  --yw-vh:100dvh; --yw-status-h:44px; }',
    'html,body{ height:var(--yw-vh)!important; min-height:var(--yw-vh)!important;',
    '  max-height:var(--yw-vh)!important; overscroll-behavior:none!important; }',
    /* 全屏壳：任何品牌都不再出现「手机壳卡片 + 四周露黑」 */
    'html.yw-fit-shell,html.yw-fit-shell body{ width:100%!important;margin:0!important;padding:0!important; }',
    'html.yw-fit-shell body #phoneContainer.phone-container{',
    '  position:fixed!important;inset:0!important;top:0!important;left:0!important;right:0!important;bottom:0!important;',
    '  width:100%!important;width:100dvw!important;height:var(--yw-vh)!important;',
    '  min-width:0!important;max-width:none!important;min-height:0!important;max-height:none!important;',
    '  margin:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;',
    '  flex-shrink:0!important;animation:none!important; }',
    'html.yw-fit-shell body #lockScreen{ position:fixed!important;inset:0!important;',
    '  width:100%!important;height:100%!important;border-radius:0!important; }',
    'html.yw-fit-shell body .app-overlay{ border-radius:0!important; }',
    /* 顶栏：所有品牌统一吃安全区，不再依赖 yw-ios-insets 判定 */
    'html.yw-fit-shell #phoneContainer > .status-bar{',
    '  padding-top:calc(8px + var(--yw-safe-top))!important;',
    '  min-height:calc(var(--yw-status-h) + var(--yw-safe-top))!important;',
    '  box-sizing:border-box!important;position:relative!important;z-index:60!important;',
    '  flex-shrink:0!important; }',
    'html.yw-fit-shell #phoneContainer .app-header,',
    'html.yw-fit-shell #phoneContainer .settings-header,',
    'html.yw-fit-shell #phoneContainer .page-header,',
    'html.yw-fit-shell #phoneContainer .contacts-header,',
    'html.yw-fit-shell #phoneContainer .discover-header{',
    '  padding-top:calc(8px + var(--yw-safe-top))!important;box-sizing:border-box!important;',
    '  position:relative!important;z-index:55!important;flex-shrink:0!important; }',
    /* 底部：Home 指示条 / 手势条不压输入栏 */
    'html.yw-fit-shell #phoneContainer .chat-input-bar,',
    'html.yw-fit-shell #phoneContainer [class*="tab-bar"],',
    'html.yw-fit-shell #phoneContainer [class*="tabbar"]{',
    '  padding-bottom:calc(6px + var(--yw-safe-bottom))!important;box-sizing:border-box!important; }',
    /* 左右安全区（横屏刘海 / 折叠屏铰链） */
    'html.yw-fit-shell #phoneContainer{ padding-left:var(--yw-safe-left);padding-right:var(--yw-safe-right); }',
    /* 锁屏时钟字体：覆盖 iOS / 鸿蒙 / 小米 / OV 系统字体，杜绝豆腐块乱码 */
    '#lockBigTime,#lockDate,#lockTime,#statusTime{',
    '  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","PingFang SC",',
    '    "HarmonyOS Sans SC","MiSans","OPlusSans","Roboto","Noto Sans CJK SC",',
    '    "WenQuanYi Micro Hei",sans-serif!important;',
    '  font-variant-numeric:tabular-nums!important; }',
    /* 超窄屏 / 大字体：顶栏不换行、不溢出 */
    '@media (max-width:359px){ html.yw-fit-shell #phoneContainer .app-header{ padding-left:10px!important;padding-right:10px!important; } }',
    /* 横屏：状态栏收窄，避免吃掉半屏 */
    '@media (orientation:landscape) and (max-height:520px){ :root{ --yw-status-h:32px!important; } }',
    /* ---------- R126 · 全 App 顶栏 / 底栏统一吃安全区 ----------
       原先只有 appstore / character / wechat / bookcity / maps 吃到安全区，
       其余 20+ 个 App 的 header 被各自 padding 简写 !important 压成 8px / 0px，
       音乐 App 甚至 0px；底栏 #ymtTabBar / .amz-tabbar 固定高度只留 8px / 4px，
       iOS 状态栏与 Home 指示条直接压住返回键和分页文字。 */
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .app-header,',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .settings-header,',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .page-header,',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .contacts-header,',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .discover-header{',
    '  padding-top:calc(8px + var(--yw-safe-top))!important;',
    '  padding-bottom:8px!important;height:auto!important;min-height:0!important;',
    '  box-sizing:border-box!important; }',
    /* 音乐 App 顶栏内容靠下：返回键 / 标题不落在刘海区 */
    'html.yw-fit-shell :is(body, #phoneContainer) #musicOverlay .app-header{',
    '  align-items:flex-end!important;padding-bottom:10px!important; }',
    /* 所有底栏（含 id 型的 #ymtTabBar、商城 .amz-tabbar、外卖 .dl-tabbar） */
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay [class*="tab-bar"],',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay [class*="tabbar"],',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay #ymtTabBar,',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .amz-tabbar,',
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .dl-tabbar{',
    '  padding-bottom:calc(6px + var(--yw-safe-bottom))!important;',
    '  height:auto!important;min-height:56px!important;box-sizing:border-box!important; }',
    /* 聊天输入栏只补 padding，不改高度 */
    'html.yw-fit-shell :is(body, #phoneContainer) .app-overlay .chat-input-bar{',
    '  padding-bottom:calc(6px + var(--yw-safe-bottom))!important;box-sizing:border-box!important; }'
  ].join('\n');
  try { (D.head || H).appendChild(css); } catch (e) {}

  /* ---------- ② 几何测量：visualViewport + env 实测 + 兜底 ---------- */
  function px(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function measureSafe() {
    var probe = D.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:env(safe-area-inset-top,0px);' +
      'padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none;';
    try { (D.body || H).appendChild(probe); } catch (e) { return { t: 0, b: 0 }; }
    var st = W.getComputedStyle(probe);
    var r = { t: px(st.height), b: px(st.paddingBottom) };
    try { probe.remove(); } catch (e) {}
    return r;
  }
  function applyGeometry() {
    var vv = W.visualViewport;
    var h = vv && vv.height ? vv.height : W.innerHeight;
    if (h > 0) H.style.setProperty('--yw-vh', h + 'px');
    var s = measureSafe();
    /* 系统给了就信系统；没给（部分 Android WebView / 老 Safari）时补最小兜底，
       只补「沉浸式全屏」场景，普通浏览器地址栏交给系统，不多加内边距。 */
    if (s.t <= 0 && (isEmbedded || standalone) && !isDesktopShell) {
      /* 长屏（比例 > 2）基本都是刘海 / 挖孔全面屏，按 44pt 兜底；
         短屏按 20pt；Android WebView 状态栏普遍 24dp。
         只写安全区，不动 --yw-status-h（两者相加会把状态栏撑太高）。 */
      var longScreen = (W.screen && W.screen.height && W.screen.width)
        ? (W.screen.height / W.screen.width > 2) : (W.innerHeight / Math.max(1, W.innerWidth) > 2);
      /* R127 · 非 iOS 不再只认 isWV：只要确实跑在沉浸式内嵌壳里（含 file:// APK），
         系统没给 env() 就按 Android 状态栏 24dp 兜底；普通手机浏览器不补，
         因为它的系统状态栏本来就不占页面内空间。 */
      var fallback = isIOS ? (longScreen ? 44 : 20) : ((isWV || isFileProto || W.__YW_NATIVE_WEBVIEW__ || W.Android || W.JsBridge || W.YWNative) ? 24 : 0);
      if (fallback) { H.style.setProperty('--yw-safe-top', fallback + 'px'); s.t = fallback; }
    }
    if (s.b <= 0 && (isEmbedded || standalone) && !isDesktopShell) {
      /* iOS Home 指示条 34px；Android 全面屏手势条按 12dp 最小兜底，
         只给明确内嵌 / 打包环境，普通浏览器不动。 */
      H.style.setProperty('--yw-safe-bottom', isIOS ? '34px' : '12px');
    }
    /* 只在真手机 / 内嵌 WebView / 主屏 WebApp 套全屏壳；桌面浏览器保持原预览。
       不按品牌白名单：指针为粗（触屏）+ 窄视口即视为手机，iOS / 华为 / vivo 通用。 */
    var coarse = false;
    try { coarse = W.matchMedia('(pointer:coarse)').matches || (W.navigator.maxTouchPoints > 0); } catch (e) {}
    var small = Math.min(W.innerWidth, W.screen ? W.screen.width : W.innerWidth) <= 1100;
    var needShell = !isDesktopShell && (isEmbedded || standalone || (small && coarse));
    H.classList.toggle('yw-fit-shell', needShell);
    try { healClock(true); } catch (e) {}
  }
  applyGeometry();
  D.addEventListener('DOMContentLoaded', applyGeometry, { once: true });
  W.addEventListener('load', applyGeometry, { once: true });
  W.addEventListener('resize', applyGeometry, { passive: true });
  W.addEventListener('orientationchange', function () { setTimeout(applyGeometry, 260); }, { passive: true });
  if (W.visualViewport) {
    W.visualViewport.addEventListener('resize', applyGeometry, { passive: true });
    W.visualViewport.addEventListener('scroll', applyGeometry, { passive: true });
  }
  /* 原生注入的 insets 优先（打包层可调用） */
  W.YWShell = W.YWShell || {};
  W.YWShell.setInsets = function (o) {
    if (!o) return;
    if (o.top != null) H.style.setProperty('--yw-safe-top', Math.max(0, +o.top || 0) + 'px');
    if (o.bottom != null) H.style.setProperty('--yw-safe-bottom', Math.max(0, +o.bottom || 0) + 'px');
    if (o.left != null) H.style.setProperty('--yw-safe-left', Math.max(0, +o.left || 0) + 'px');
    if (o.right != null) H.style.setProperty('--yw-safe-right', Math.max(0, +o.right || 0) + 'px');
    try { healClock(true); } catch (e) {}
  };

  /* ---------- ③ 锁屏时钟自愈：绝不出现空白 / 占位 / 乱码 ---------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clockParts() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    var ap = '', hh = h;
    try {
      var fmt = W.localStorage && W.localStorage.getItem('yuwan_clock12');
      if (fmt === '12') { ap = h >= 12 ? 'PM' : 'AM'; hh = h % 12 || 12; }
    } catch (e) {}
    return {
      hm: pad(hh) + ':' + pad(m), ap: ap,
      date: (d.getMonth() + 1) + '月' + d.getDate() + '日 星期' + '日一二三四五六'.charAt(d.getDay()),
      full24: pad(h) + ':' + pad(m)
    };
  }
  function bad(t, kind) {
    if (!t) return true;
    t = String(t).trim();
    if (!t || /--|undefined|NaN|\[object|null|NaN%|\uFFFD|[\uE000-\uF8FF]/.test(t)) return true;
    if (kind === 'time') return !/\d{1,2}\s*:\s*\d{2}/.test(t);
    if (kind === 'date') return !/\d{1,2}\s*月\s*\d{1,2}\s*日/.test(t) || t.indexOf('星期') < 0;
    return false;
  }
  function healClock(force) {
    var p = clockParts();
    var big = D.getElementById('lockBigTime');
    /* 只在「空 / 占位 / 乱码」时重写，正常时钟交给主脚本维护，
       避免覆盖 12 小时制里的 <span class="lock-ampm"> 结构。 */
    if (big && bad(big.textContent, 'time')) {
      big.innerHTML = p.hm + (p.ap ? '<span class="lock-ampm">' + p.ap + '</span>' : '');
    }
    var dt = D.getElementById('lockDate');
    if (dt && bad(dt.textContent, 'date')) dt.textContent = p.date;
    ['lockTime', 'statusTime'].forEach(function (id) {
      var e = D.getElementById(id);
      if (e && bad(e.textContent, 'time')) e.textContent = p.full24;
    });
    /* :empty 隐藏规则的首帧兜底：写完内容后用 important 强制可见 */
    [big, dt].forEach(function (e) {
      if (e && e.textContent.trim()) { try { e.style.setProperty('visibility', 'visible', 'important'); } catch (x) {} }
    });
    return p;
  }
  W.__ywClockHeal = healClock;
  healClock(false);
  setInterval(function () { healClock(false); }, 15000);
  D.addEventListener('visibilitychange', function () { if (D.visibilityState === 'visible') healClock(false); });
  W.addEventListener('pageshow', function () { healClock(true); });
  W.addEventListener('focus', function () { healClock(false); });

  /* ---------- ④ 全局返回守卫：iOS 右滑不再导航到乱码锁屏 ---------- */
  /* 早于 main.js 建立历史栈，所有 popstate 都拦在页内处理 */
  var guarded = false;
  function initHistory() {
    if (guarded) return; guarded = true;
    try {
      W.history.replaceState({ yw: 'root' }, '', W.location.href);
      W.history.pushState({ yw: 'guard' }, '', W.location.href);
    } catch (e) {}
  }
  try { initHistory(); } catch (e) {}
  W.__ywBackGuard = true;   /* main.js 的 embedded 守卫会据此避免重复注册 */

  function visible(e) {
    if (!e) return false;
    var s = W.getComputedStyle(e);
    return s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity || '1') > 0.05;
  }
  function closeTopLayer() {
    /* 1) 最高优先：各类弹窗 / 面板 */
    var modalSel = '.modal-overlay.active, #stVerifyOverlay.stv-on, #monoNoticeOverlay.on, ' +
      '#chEditorModal.active, #chDetailModal.active, #chExportModal.active, ' +
      '.yw-sheet.on, .sheet.on, [id$="Sheet"].active';
    var nodes = D.querySelectorAll(modalSel);
    for (var i = nodes.length - 1; i >= 0; i--) {
      if (!visible(nodes[i])) continue;
      var n = nodes[i];
      try { if (n.id === 'stVerifyOverlay' && W.YWST) W.YWST.close(); } catch (e) {}
      try { if (n.id === 'monoNoticeOverlay' && W.closeUpdateLog) W.closeUpdateLog(); } catch (e) {}
      n.classList.remove('active', 'on', 'stv-on');
      return true;
    }
    /* 2) App 层：关最上面那个 */
    var apps = [];
    D.querySelectorAll('.app-overlay').forEach(function (o) { if (visible(o)) apps.push(o); });
    if (apps.length) {
      var ov = apps[apps.length - 1], id = (ov.id || '').replace(/Overlay$/, '');
      try { if (typeof W.closeApp === 'function') { W.closeApp(id || undefined); return true; } } catch (e) {}
      ov.classList.remove('active'); return true;
    }
    /* 3) 聊天详情页 → 回聊天列表 */
    try {
      var cd = D.getElementById('chatDetailView'), cl = D.getElementById('chatListView');
      if (cd && visible(cd) && cl) { cd.style.display = 'none'; cl.style.display = ''; return true; }
    } catch (e) {}
    return false;
  }
  var lastBack = 0;
  function onBack(e) {
    var t = Date.now(); if (t - lastBack < 240) { try { initHistory(); } catch (x) {} return; }
    lastBack = t;
    try { if (e && e.preventDefault) e.preventDefault(); } catch (x) {}
    var closed = false;
    try { closed = closeTopLayer(); } catch (x) {}
    /* 关键：不管有没有关掉层，都立刻回补历史、刷新时钟、且绝不显示锁屏 */
    try { W.history.pushState({ yw: 'guard' }, '', W.location.href); } catch (x) {}
    try { healClock(true); } catch (x) {}
    try {
      var ls = D.getElementById('lockScreen');
      /* 已经解锁过就别因为一次右滑把用户扔回锁屏 */
      var unlocked = (W.__ywWasUnlocked === true) || (typeof W.isLocked !== 'undefined' && W.isLocked === false);
      if (ls && unlocked) { ls.style.display = 'none'; ls.classList.add('hidden'); }
    } catch (x) {}
    try { if (W.YWAI && W.YWAI.note) W.YWAI.note('系统 · 返回守卫', closed ? '关闭一层' : '回到桌面', ''); } catch (x) {}
  }
  W.addEventListener('popstate', onBack, false);
  D.addEventListener('backbutton', onBack, false);
  try {
    var Cap = W.Capacitor && (W.Capacitor.Plugins || W.CapPlugins);
    if (Cap && Cap.App && typeof Cap.App.addListener === 'function') {
      Cap.App.addListener('backButton', function () { onBack({ type: 'capacitor' }); });
    }
  } catch (e) {}
  W.__ywFitRepair = function () { applyGeometry(); healClock(true); };
  W.__ywBackClose = closeTopLayer;

  /* ---------- ⑤ 卡顿自巡检（每轮改动打开页面自动跑一次） ----------
     两段各 2.5 秒：boot = 冷启动期（含脚本阶梯重跑）、idle = 静置期。
     结束即停，不常驻、不轮询 DOM，自身不制造卡顿。
     结果挂 window.__ywPerfReport，控制台各打印一行。 */
  function perfWatch() {
    var po = null, longAt = [];
    try {
      po = new PerformanceObserver(function (list) {
        var es = list.getEntries();
        for (var i = 0; i < es.length; i++) longAt.push(Math.round(es[i].startTime));
      });
      po.observe({ entryTypes: ['longtask'] });
    } catch (e) {}
    function sample(label, done) {
      var frames = [], start = 0, ltFrom = longAt.length;
      function step(ts) {
        if (!start) start = ts;
        frames.push(ts);
        if (ts - start < 2500) { W.requestAnimationFrame(step); return; }
        var gaps = [], slow = 0, maxGap = 0;
        for (var i = 1; i < frames.length; i++) {
          var g = frames[i] - frames[i - 1];
          gaps.push(g); if (g > 32) slow++; if (g > maxGap) maxGap = g;
        }
        var avg = gaps.length ? gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length : 16.7;
        var lts = longAt.slice(ltFrom); ltFrom = longAt.length;
        var rep = {
          fps: Math.round(1000 / avg), frames: frames.length, slowFrames: slow,
          maxFrameMs: Math.round(maxGap), longTasks: lts.length, longAtMs: lts,
          avgFrameMs: Math.round(avg * 10) / 10,
          verdict: (1000 / avg >= 55 && !lts.length && slow <= 2) ? '丝滑' : (1000 / avg >= 45 ? '轻微抖动' : '需排查')
        };
        try { console.info('[鱼丸机·卡顿自检·' + label + '] ' + rep.fps + 'fps / 掉帧 ' + rep.slowFrames +
          ' / 最长帧 ' + rep.maxFrameMs + 'ms / 长任务 ' + rep.longTasks + ' → ' + rep.verdict); } catch (e) {}
        done(rep);
      }
      try { W.requestAnimationFrame(step); } catch (e) { done(null); }
    }
    sample('启动期', function (boot) {
      W.__ywPerfReport = { boot: boot, idle: null, verdict: boot ? boot.verdict : '未知' };
      setTimeout(function () {
        sample('静置期', function (idle) {
          W.__ywPerfReport = { boot: boot, idle: idle, verdict: idle ? idle.verdict : '未知' };
          try { po && po.disconnect(); } catch (e) {}
        });
      }, 800);
    });
  }
  if (D.readyState === 'complete' || D.readyState === 'interactive') setTimeout(perfWatch, 700);
  else D.addEventListener('DOMContentLoaded', function () { setTimeout(perfWatch, 700); }, { once: true });

  /* 记录「已经解锁过」：右滑返回时据此不回锁屏 */
  var unlockWatch = setInterval(function () {
    var ls = D.getElementById('lockScreen');
    if (ls && (ls.style.display === 'none' || ls.classList.contains('hidden') ||
        (W.getComputedStyle && W.getComputedStyle(ls).display === 'none'))) {
      W.__ywWasUnlocked = true;
      healClock(true);
      clearInterval(unlockWatch);
    }
  }, 600);
  setTimeout(function () { clearInterval(unlockWatch); }, 30000);
})();
