/* =====================================================================
   R86 · 图标工作台（IconFX）
   形状（原样 / 心形 / 星形）· 全部 / 单一图标
   外框描边 · SVG 线条描边 · SVG 颜色 · 高自由度阴影
   存档：主档 + 时间戳镜像双写，刷新 / 新标签页 / 异步回填都不丢
   性能：仅 1 个精确 childList 监听（#homePages / #dockApps），静止零工作
   ===================================================================== */
(function () {
  'use strict';
  var W = window, D = document;
  var KEY = 'yw86_iconfx_v1', MKEY = 'yw86_iconfx_v1_mirror';

  var DEF = {
    enabled: false,
    shape: 'none',            /* none | heart | star */
    scope: 'all',             /* R109: all | home | dock | single（与悬浮球一样可设范围） */
    singleId: '',
    perShape: {},             /* { appId: 'heart' | 'star' | 'none' } */
    outlineW: 0,              /* 外框描边宽度 px */
    outlineColor: '#1c1c1e',
    svgStrokeOn: false,
    svgStrokeW: 1.6,
    svgStrokeColor: '#1c1c1e',
    svgColorOn: false,
    svgColor: '#ffffff',
    shadowOn: true,
    shadowX: 0, shadowY: 6, shadowBlur: 18,
    shadowColor: '#000000', shadowAlpha: 20
  };

  /* ---------- 形状遮罩（纯路径，alpha 蒙版；边框会沿形状内缘保留） ---------- */
  var HEART = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='M50 89 C 21 69 6 49 6 32 C 6 16 18 7 31 7 C 41 7 47 13 50 22 C 53 13 59 7 69 7 C 82 7 94 16 94 32 C 94 49 79 69 50 89 Z'/></svg>";
  var STAR  = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='M50 5 L61.8 37.2 L96 37.2 L68.6 57.6 L79.4 90 L50 70 L20.6 90 L31.4 57.6 L4 37.2 L38.2 37.2 Z'/></svg>";
  function maskUri(svg) {
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27') + '")';
  }
  var MASKS = { heart: maskUri(HEART), star: maskUri(STAR) };
  var HD = 'M50 89 C 21 69 6 49 6 32 C 6 16 18 7 31 7 C 41 7 47 13 50 22 C 53 13 59 7 69 7 C 82 7 94 16 94 32 C 94 49 79 69 50 89 Z';
  var SD = 'M50 5 L61.8 37.2 L96 37.2 L68.6 57.6 L79.4 90 L50 70 L20.6 90 L31.4 57.6 L4 37.2 L38.2 37.2 Z';
  var OUTLINE_D = { heart: HD, star: SD };

  /* ---------- 存档 ---------- */
  function clone(o) { var r = {}, k; for (k in DEF) r[k] = DEF[k]; if (o) for (k in DEF) if (o[k] !== undefined) r[k] = o[k]; return r; }
  function load() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    try {
      var mm = JSON.parse(localStorage.getItem(MKEY) || 'null');
      if (mm && mm.s && typeof mm.s === 'object') o = mm.s;   /* 镜像 = 最后一次用户操作 */
    } catch (e) {}
    var r = clone(o);
    if (!r.perShape || typeof r.perShape !== 'object') r.perShape = {};
    if (['none', 'heart', 'star'].indexOf(r.shape) < 0) r.shape = 'none';
    if (['all', 'home', 'dock', 'single'].indexOf(r.scope) < 0) r.scope = 'all';
    r.outlineW = Math.max(0, Math.min(8, +r.outlineW || 0));
    r.svgStrokeW = Math.max(0.4, Math.min(6, +r.svgStrokeW || 1.6));
    r.shadowX = Math.max(-24, Math.min(24, +r.shadowX || 0));
    r.shadowY = Math.max(-24, Math.min(32, +r.shadowY || 6));
    r.shadowBlur = Math.max(0, Math.min(48, +r.shadowBlur || 18));
    r.shadowAlpha = Math.max(0, Math.min(100, +r.shadowAlpha || 20));
    return r;
  }
  var S = load();
  W.__YW86_ICON_STATE = S;      /* R86 修 BUG：启动后即可被外部读到，不必等第一次 save */
  function save() {
    var txt = JSON.stringify(S);
    try { localStorage.setItem(KEY, txt); } catch (e) {}
    try { localStorage.setItem(MKEY, JSON.stringify({ t: Date.now(), s: S })); } catch (e) {}
    W.__YW86_ICON_STATE = S;
  }
  /* 启动一次性自愈：任何异步 IDB 回填把主档改旧，用镜像纠正回来 */
  function selfHeal() {
    try {
      var mm = JSON.parse(localStorage.getItem(MKEY) || 'null');
      if (!mm || !mm.s) return;
      var cur = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!cur || JSON.stringify(cur) !== JSON.stringify(mm.s)) {
        localStorage.setItem(KEY, JSON.stringify(mm.s));
        S = clone(mm.s);
      }
    } catch (e) {}
  }
  selfHeal();

  /* ---------- 颜色工具 ---------- */
  function hex2rgb(h) {
    h = String(h || '#000000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (!isFinite(n)) n = 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, alpha) {
    var c = hex2rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (Math.max(0, Math.min(100, +alpha || 0)) / 100).toFixed(2) + ')';
  }

  /* ---------- SVG 逐元素改色（不把 fill=none 的线条图标填实） ---------- */
  function restoreSvg() {
    var els = D.querySelectorAll('[data-iw-f],[data-iw-s],[data-iw-sw],[data-iw-cs]');
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.hasAttribute('data-iw-f')) {
        var v = e.getAttribute('data-iw-f');
        if (v === '__NONE__') e.removeAttribute('fill'); else e.setAttribute('fill', v);
        e.style.removeProperty('fill');            /* 清 inline important */
        e.removeAttribute('data-iw-f');
      }
      if (e.hasAttribute('data-iw-s')) {
        var s = e.getAttribute('data-iw-s');
        if (s === '__NONE__') e.removeAttribute('stroke'); else e.setAttribute('stroke', s);
        e.style.removeProperty('stroke');
        e.style.removeProperty('stroke-width');
        e.removeAttribute('data-iw-s');
      }
      if (e.hasAttribute('data-iw-sw')) {
        var sw = e.getAttribute('data-iw-sw');
        if (sw === '__NONE__') e.removeAttribute('stroke-width'); else e.setAttribute('stroke-width', sw);
        e.removeAttribute('data-iw-sw');
      }
      /* R86 修 BUG：SVG 颜色也要接管线条图标（桌面图标绝大多数是 stroke 线条图，
         只改 fill 会导致「统一 SVG 颜色」对几乎所有图标无效）。 */
      if (e.hasAttribute('data-iw-cs')) {
        var cv = e.getAttribute('data-iw-cs');
        if (cv === '__NONE__') e.removeAttribute('stroke'); else e.setAttribute('stroke', cv);
        e.style.removeProperty('stroke');
        e.removeAttribute('data-iw-cs');
      }
    }
  }
  function paintSvg(svg) {
    if (!svg) return;
    if (S.svgColorOn) {
      var rf = svg.getAttribute('fill');
      if (rf !== 'none') {
        svg.setAttribute('data-iw-f', rf === null ? '__NONE__' : rf);
        svg.setAttribute('fill', S.svgColor);
        svg.style.setProperty('fill', S.svgColor, 'important');
      }
      var kids = svg.querySelectorAll('[fill]');
      for (var i = 0; i < kids.length; i++) {
        var v = kids[i].getAttribute('fill');
        if (v !== 'none') {
          kids[i].setAttribute('data-iw-f', v); kids[i].setAttribute('fill', S.svgColor);
          kids[i].style.setProperty('fill', S.svgColor, 'important');
        }
      }
      /* 线条图标：stroke 同样接管；开了「线条描边」则由描边色优先，避免两套属性打架 */
      if (!S.svgStrokeOn) {
        var sa = [svg].concat(Array.prototype.slice.call(svg.querySelectorAll('*')));
        for (var q = 0; q < sa.length; q++) {
          var se = sa[q];
          if (!se.getAttribute) continue;
          var sva = se.getAttribute('stroke');
          if (sva === null || sva === 'none') continue;
          se.setAttribute('data-iw-cs', sva);
          se.setAttribute('stroke', S.svgColor);
          se.style.setProperty('stroke', S.svgColor, 'important');
        }
      }
    }
    if (S.svgStrokeOn) {
      var all = [svg].concat(Array.prototype.slice.call(svg.querySelectorAll('*')));
      for (var j = 0; j < all.length; j++) {
        var e = all[j];
        if (!e.setAttribute || !e.tagName) continue;
        var tag = String(e.tagName).toLowerCase();
        if (['path', 'rect', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'g', 'svg'].indexOf(tag) < 0) continue;
        var sv = e.getAttribute('stroke');
        e.setAttribute('data-iw-s', sv === null ? '__NONE__' : sv);
        e.setAttribute('stroke', S.svgStrokeColor);
        e.style.setProperty('stroke', S.svgStrokeColor, 'important');
        var sw = e.getAttribute('stroke-width');
        e.setAttribute('data-iw-sw', sw === null ? '__NONE__' : sw);
        e.setAttribute('stroke-width', String(S.svgStrokeW));
        e.style.setProperty('stroke-width', S.svgStrokeW + 'px', 'important');
      }
    }
  }

  /* ---------- 应用 ---------- */
  function idOf(host, icon) {
    return (host && (host.getAttribute('data-id') || host.getAttribute('data-app-id'))) ||
           (icon && (icon.getAttribute('data-id') || icon.getAttribute('data-app-id'))) || '';
  }
  function shapeFor(id, host) {
    if (S.perShape[id] !== undefined) return S.perShape[id];
    if (S.scope === 'single') return id === S.singleId ? S.shape : 'none';
    /* R109 · 作用范围：桌面页 / Dock 分开控制，跟悬浮球的「仅桌面 / 一直」同一套思路 */
    if (S.scope === 'home' || S.scope === 'dock') {
      var inDock = !!(host && host.closest && host.closest('#dockApps'));
      if (S.scope === 'dock' && !inDock) return 'none';
      if (S.scope === 'home' && inDock) return 'none';
    }
    return S.shape;
  }
  var painted = false;   /* 只有真的改过 SVG 才需要 restore，静止零工作 */

  /* ===================================================================
     R87 · 紧急性能修复（用户反馈「又变卡了」）
     全站有十几个 MutationObserver 监听 document.body 的 subtree，
     而 apply() 每次会写 28 个图标 × N 个 SVG 属性。只要有任何一处
     周期性巡检改动 DOM，就会形成「MO → apply 写 DOM → 再触发所有 MO」
     的连锁放大，静止时 CPU 也下不来，真机 WebView 上表现为掉帧。
     这里做状态签名短路：状态没变 + 所有图标都已应用 → 一个字节都不写，
     连锁当场断开。DOM 被重建（新图标缺 iw-target）时仍能自动重刷。
     =================================================================== */
  function stateSig() {
    return [S.enabled, S.shape, S.scope, S.singleId, JSON.stringify(S.perShape),
      S.outlineW, S.outlineColor, S.svgStrokeOn, S.svgStrokeW, S.svgStrokeColor,
      S.svgColorOn, S.svgColor, S.shadowOn, S.shadowX, S.shadowY,
      S.shadowBlur, S.shadowColor, S.shadowAlpha].join('|');
  }
  function domApplied() {
    var ws = D.querySelectorAll('.app-icon-wrapper');
    if (!ws.length) return false;
    for (var i = 0; i < ws.length; i++) {
      var has = ws[i].classList.contains('iw-target');
      if (S.enabled ? !has : has) return false;   /* 开=都要有，关=都要没有 */
    }
    return true;
  }
  var lastSig = '';
  function apply() {
    var sg = stateSig();
    if (sg === lastSig && domApplied()) return;   /* ★ 静止零 DOM 写入 */
    lastSig = sg;
    /* R86 性能：默认关闭时整张生效样式表禁用、且不查 DOM、不遍历图标 */
    if (painted) { restoreSvg(); painted = false; }
    var old = D.querySelectorAll('.iw-target,.iw-shaped-host');
    for (var i = 0; i < old.length; i++) {
      old[i].classList.remove('iw-target', 'iw-shaped-host');
      old[i].style.removeProperty('position');
      var o = old[i].querySelector(':scope > .iw-outline');
      if (o) o.style.display = 'none';
    }
    var shaped = D.querySelectorAll('.app-icon.iw-shape');
    for (var j = 0; j < shaped.length; j++) {
      shaped[j].classList.remove('iw-shape');
      shaped[j].style.removeProperty('--iw-mask');
      shaped[j].style.removeProperty('border-radius');
    }
    var B = D.body, H = D.documentElement;
    /* R86 · 状态放 html 的 data-* 属性：主脚本会整体覆写 body/html 的 className
       （门禁 / 锁屏 / 主题都会写），用 class 会在切换后把效果抹掉。
       data 属性是独立 attribute，不受 className 赋值影响。 */
    H.setAttribute('data-iw', S.enabled ? 'on' : 'off');
    H.setAttribute('data-iw-shadow', (S.enabled && S.shadowOn) ? '1' : '0');
    H.setAttribute('data-iw-stroke', (S.enabled && S.svgStrokeOn) ? '1' : '0');
    /* 生效规则单独一张样式表：关闭时 disabled=true，浏览器根本不评估这 40 条规则 */
    var fxSheet = D.getElementById('ywR86Fx');
    if (fxSheet) fxSheet.disabled = !S.enabled;
    B.classList.toggle('iw-on', !!S.enabled);   /* 兼容旧选择器，非权威 */
    if (!S.enabled) return;

    var st = B.style;
    st.setProperty('--iw-ow', S.outlineW + 'px');
    st.setProperty('--iw-oc', S.outlineColor);
    st.setProperty('--iw-st', S.svgStrokeColor);
    st.setProperty('--iw-sw', S.svgStrokeW + 'px');
    var sh = rgba(S.shadowColor, S.shadowAlpha);
    st.setProperty('--iw-bs', S.shadowOn
      ? (S.shadowX + 'px ' + S.shadowY + 'px ' + S.shadowBlur + 'px ' + sh)
      : 'none');
    st.setProperty('--iw-sx', S.shadowX + 'px');
    st.setProperty('--iw-sy', S.shadowY + 'px');
    st.setProperty('--iw-sb', S.shadowBlur + 'px');
    st.setProperty('--iw-sc', sh);

    var icons = D.querySelectorAll('.app-icon');
    for (var k = 0; k < icons.length; k++) {
      var icon = icons[k];
      var host = icon.closest ? icon.closest('.app-icon-wrapper') : null;
      if (!host) continue;
      var id = idOf(host, icon);
      var shp = shapeFor(id, host);
      host.classList.add('iw-target');
      if (shp && shp !== 'none' && MASKS[shp]) {
        icon.classList.add('iw-shape');
        icon.style.setProperty('--iw-mask', MASKS[shp]);
        /* applyIconInline 会写 inline border-radius!important，后写覆盖，形状才干净 */
        icon.style.setProperty('border-radius', '0', 'important');
        host.classList.add('iw-shaped-host');
        /* R86 · 描边用未裁的矢量轮廓层：mask 会裁掉 border 外侧，
           放在 wrapper 上的 SVG 才能画出完整、沿形状的描边。 */
        host.style.setProperty('position', 'relative', 'important');
        var ol = host.querySelector(':scope > .iw-outline');
        if (!ol) {
          ol = D.createElementNS('http://www.w3.org/2000/svg', 'svg');
          ol.setAttribute('class', 'iw-outline');
          ol.setAttribute('viewBox', '0 0 100 100');
          ol.setAttribute('preserveAspectRatio', 'none');
          ol.setAttribute('aria-hidden', 'true');
          host.appendChild(ol);
        }
        var iw = icon.offsetWidth || 60, ih = icon.offsetHeight || iw;
        ol.style.cssText = 'position:absolute;pointer-events:none;z-index:3;overflow:visible;' +
          'left:' + icon.offsetLeft + 'px;top:' + icon.offsetTop + 'px;' +
          'width:' + iw + 'px;height:' + ih + 'px;';
        var sw = (S.outlineW * 100 / iw).toFixed(2);
        ol.innerHTML = '<path d="' + OUTLINE_D[shp] + '" fill="none" stroke="' + S.outlineColor +
          '" stroke-width="' + sw + '" stroke-linejoin="round"/>';
        ol.style.display = (S.outlineW > 0) ? 'block' : 'none';
      }
      paintSvg(icon.querySelector('svg'));
    }
    painted = !!(S.svgColorOn || S.svgStrokeOn);
  }
  var _raf = 0;
  function schedule() {
    if (_raf) return;
    try { _raf = W.requestAnimationFrame(function () { _raf = 0; apply(); }); } catch (e) { _raf = 0; }
  }
  W.__YW86_ICON_APPLY = schedule;
  W.__YW86_ICON_FORCE = function () { lastSig = ''; apply(); };

  /* ---------- UI ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function seg(id, opts) {
    return '<div class="segmented iw-seg" id="' + id + '">' + opts.map(function (o) {
      return '<button data-v="' + o[0] + '" onclick="YWICONFX.segClick(\'' + id + '\',\'' + o[0] + '\')">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function slider(id, label, min, max, step, valId, unit) {
    return '<div class="beautify-row iw-slider"><span>' + label + '</span>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" oninput="YWICONFX.num(\'' + id + '\')">' +
      '<b id="' + valId + '"></b></div>';
  }
  function colorRow(id, label, preset) {
    var dots = ['#1c1c1e', '#ffffff', '#8e8e93', '#FF3B30', '#0A84FF'].map(function (c) {
      return '<i class="iw-dot" style="background:' + c + '" onclick="YWICONFX.color(\'' + id + '\',\'' + c + '\')"></i>';
    }).join('');
    return '<div class="iw-colorrow"><span>' + label + '</span><div class="iw-colors">' + dots +
      '<input type="color" id="' + id + '" oninput="YWICONFX.colorInput(\'' + id + '\')"></div></div>';
  }

  function injectUI() {
    var list = D.querySelector('#beautifyOverlay .beautify-list');
    if (!list || D.getElementById('iwCard')) return;
    var c = D.createElement('div');
    c.className = 'beautify-card iw-card';
    c.id = 'iwCard';
    c.setAttribute('data-bp-group', 'icons');
    c.innerHTML =
      '<div class="beautify-title">图标工作台</div>' +
      '<div class="iw-sub">形状 · 描边 · 阴影 · SVG 颜色</div>' +
      '<div class="beautify-row"><span>启用图标自定义</span><div class="switch" id="iwOn" onclick="YWICONFX.toggle()"></div></div>' +

      '<div class="iw-sec">形状</div>' +
      seg('iwShape', [['none', '原样'], ['heart', '心形'], ['star', '星形']]) +
      seg('iwScope', [['all', '全部图标'], ['home', '仅桌面页'], ['dock', '仅 Dock'], ['single', '单个图标']]) +
      '<div class="iw-picker-hd" id="iwPickerHd">选择要单独设置的图标</div>' +
      '<div class="iw-picker" id="iwPicker"></div>' +
      '<div class="beautify-row clickable" onclick="YWICONFX.clearSingle()"><span style="color:#8e8e93;">清除单个形状设置</span><span class="beautify-val">›</span></div>' +

      '<div class="iw-sec">描边</div>' +
      slider('iwOW', '外框宽度', 0, 8, 0.5, 'iwOWV', 'px') +
      colorRow('iwOC', '外框颜色') +
      '<div class="beautify-row"><span>SVG 线条描边</span><div class="switch" id="iwStrokeOn" onclick="YWICONFX.toggleStroke()"></div></div>' +
      slider('iwSW', '线条粗细', 0.4, 6, 0.1, 'iwSWV', 'px') +
      colorRow('iwSC', '线条颜色') +

      '<div class="iw-sec">SVG 颜色</div>' +
      '<div class="beautify-row"><span>统一 SVG 颜色</span><div class="switch" id="iwSvgOn" onclick="YWICONFX.toggleSvg()"></div></div>' +
      colorRow('iwSvgC', '图形颜色') +

      '<div class="iw-sec">阴影 · 高自由度</div>' +
      '<div class="beautify-row"><span>启用阴影</span><div class="switch" id="iwShadowOn" onclick="YWICONFX.toggleShadow()"></div></div>' +
      slider('iwSX', '水平偏移', -24, 24, 1, 'iwSXV', 'px') +
      slider('iwSY', '垂直偏移', -24, 32, 1, 'iwSYV', 'px') +
      slider('iwSB', '模糊', 0, 48, 1, 'iwSBV', 'px') +
      slider('iwSA', '浓度', 0, 100, 1, 'iwSAV', '%') +
      colorRow('iwShC', '阴影颜色') +
      '<div class="beautify-row clickable" onclick="YWICONFX.reset()"><span>恢复默认</span><span class="beautify-val">›</span></div>';
    list.appendChild(c);
    renderPicker();
    syncUI();
    try { W.__ywSyncRangeNow && W.__ywSyncRangeNow(); } catch (e) {}
  }

  function renderPicker() {
    var box = D.getElementById('iwPicker'); if (!box) return;
    var apps = [];
    try { apps = (W.getAppsData && W.getAppsData()) || []; } catch (e) {}
    var seen = {}, h = '', n = 0;
    for (var i = 0; i < apps.length && n < 60; i++) {
      var a = apps[i]; if (!a || !a.id || seen[a.id]) continue;
      seen[a.id] = 1; n++;
      var sv = a.svg || a.icon || '';
      if (typeof sv !== 'string') sv = '';
      h += '<button class="iw-app' + (S.singleId === a.id ? ' on' : '') + '" data-id="' + esc(a.id) + '" onclick="YWICONFX.pick(\'' + esc(a.id) + '\')">' +
        '<span class="iw-app-ic">' + sv + '</span><span class="iw-app-n">' + esc(a.name || a.id) + '</span>' +
        (S.perShape[a.id] ? '<i class="iw-app-dot"></i>' : '') + '</button>';
    }
    /* R86 修 BUG：Dock 专属 App 不在 appsData 里，从真实 DOM 补齐，单选才选得到 */
    var dw = D.querySelectorAll('.app-icon-wrapper[data-id]');
    for (var q = 0; q < dw.length && n < 80; q++) {
      var did = dw[q].getAttribute('data-id');
      if (!did || seen[did]) continue;
      seen[did] = 1; n++;
      var icn = dw[q].querySelector('.app-icon');
      var sv2 = icn ? (icn.querySelector('svg') ? icn.querySelector('svg').outerHTML : '') : '';
      var nm = (dw[q].querySelector('.app-name,.app-label') || {}).textContent || did;
      h += '<button class="iw-app' + (S.singleId === did ? ' on' : '') + '" data-id="' +
        esc(did) + '" onclick="YWICONFX.pick(\'' + esc(did) + '\')">' +
        '<span class="iw-app-ic">' + sv2 + '</span><span class="iw-app-n">' + esc(nm.trim()) + '</span>' +
        (S.perShape[did] ? '<i class="iw-app-dot"></i>' : '') + '</button>';
    }
    box.innerHTML = h || '<div class="iw-empty">暂无可选图标</div>';
    var hd = D.getElementById('iwPickerHd');
    if (hd) hd.style.display = S.scope === 'single' ? 'block' : 'none';
    box.style.display = S.scope === 'single' ? 'grid' : 'none';
  }

  function syncUI() {
    var on = function (id, v) { var e = D.getElementById(id); if (e) e.classList.toggle('on', !!v); };
    on('iwOn', S.enabled); on('iwStrokeOn', S.svgStrokeOn);
    on('iwSvgOn', S.svgColorOn); on('iwShadowOn', S.shadowOn);
    var pairs = [['iwShape', S.shape], ['iwScope', S.scope]];
    pairs.forEach(function (p) {
      var e = D.getElementById(p[0]); if (!e) return;
      Array.prototype.forEach.call(e.querySelectorAll('button'), function (b) {
        b.classList.toggle('active', b.getAttribute('data-v') === p[1]);
      });
    });
    var vals = {
      iwOW: S.outlineW, iwSW: S.svgStrokeW, iwSX: S.shadowX,
      iwSY: S.shadowY, iwSB: S.shadowBlur, iwSA: S.shadowAlpha
    };
    Object.keys(vals).forEach(function (id) {
      var e = D.getElementById(id); if (e) e.value = vals[id];
      var v = D.getElementById(id + 'V');
      if (v) v.textContent = (id === 'iwSA' ? vals[id] + ' %' : (id === 'iwSW' ? (+vals[id]).toFixed(1) : vals[id]) + ' px');
    });
    [['iwOC', S.outlineColor], ['iwSC', S.svgStrokeColor], ['iwSvgC', S.svgColor], ['iwShC', S.shadowColor]].forEach(function (p) {
      var e = D.getElementById(p[0]); if (e) e.value = p[1];
    });
    renderPicker();
  }

  /* ---------- 对外 API ---------- */
  var API = {
    state: function () { return S; },
    apply: function () { save(); apply(); },
    toggle: function () { S.enabled = !S.enabled; save(); apply(); syncUI(); toast(S.enabled ? '图标自定义已启用' : '图标自定义已关闭'); },
    segClick: function (group, v) {
      if (group === 'iwShape') S.shape = v;
      else S.scope = v;
      /* 单选模式下把当前形状立刻落到选中的那个图标上 */
      if (S.scope === 'single' && S.singleId && group === 'iwShape') {
        if (v === 'none') delete S.perShape[S.singleId]; else S.perShape[S.singleId] = v;
      }
      save(); apply(); syncUI();
      try { W.__ywSyncRangeNow && W.__ywSyncRangeNow(); } catch (e) {}
    },
    pick: function (id) {
      S.singleId = id; S.scope = 'single';
      if (S.shape === 'none') delete S.perShape[id]; else S.perShape[id] = S.shape;
      save(); apply(); syncUI();
    },
    clearSingle: function () { S.perShape = {}; save(); apply(); syncUI(); toast('已清除单个形状'); },
    num: function (id) {
      var e = D.getElementById(id); if (!e) return;
      var v = parseFloat(e.value);
      var map = { iwOW: 'outlineW', iwSW: 'svgStrokeW', iwSX: 'shadowX', iwSY: 'shadowY', iwSB: 'shadowBlur', iwSA: 'shadowAlpha' };
      S[map[id]] = v;
      var lab = D.getElementById(id + 'V');
      if (lab) lab.textContent = (id === 'iwSA' ? v + ' %' : (id === 'iwSW' ? v.toFixed(1) : Math.round(v)) + ' px');
      save(); apply();
    },
    colorInput: function (id) {
      var e = D.getElementById(id); if (!e) return;
      API.color(id, e.value, true);
    },
    color: function (id, val, fromInput) {
      var map = { iwOC: 'outlineColor', iwSC: 'svgStrokeColor', iwSvgC: 'svgColor', iwShC: 'shadowColor' };
      S[map[id]] = val;
      var e = D.getElementById(id); if (e && !fromInput) e.value = val;
      save(); apply();
    },
    toggleStroke: function () { S.svgStrokeOn = !S.svgStrokeOn; save(); apply(); syncUI(); },
    toggleSvg: function () { S.svgColorOn = !S.svgColorOn; save(); apply(); syncUI(); },
    toggleShadow: function () { S.shadowOn = !S.shadowOn; save(); apply(); syncUI(); },
    reset: function () { S = clone(null); save(); apply(); syncUI(); toast('图标已恢复默认'); },
    /* 测试 / 外部调用便捷入口 */
    setEnabled: function (v) { S.enabled = !!v; save(); apply(); syncUI(); }
  };
  function toast(t) { try { W.showToast && W.showToast(t); } catch (e) {} }
  W.YWICONFX = API;

  /* ---------- 启动：注入 + 应用 + 1 个精确 childList 监听 ---------- */
  function boot() {
    injectUI();
    apply();
    [0, 300, 1400].forEach(function (d) { setTimeout(apply, d); });
    try {
      /* R87-b · 紧急性能修复：旧版 childList 里任何节点变动（toast / 状态栏 /
         聊天文本 / 时钟）都会触发 schedule → apply 遍历 28 个图标 + domApplied()。
         全站十几个 body 巡检不断写 DOM，等于持续唤醒它。这里只认「图标节点」。 */
      var mo = new MutationObserver(function (records) {
        function isIconNode(n) {
          if (!n || n.nodeType !== 1) return false;
          try {
            if (n.matches && n.matches('.app-icon-wrapper,.app-icon')) return true;
            if (n.querySelector && n.querySelector('.app-icon-wrapper,.app-icon')) return true;
          } catch (e) {}
          return false;
        }
        for (var i = 0; i < records.length; i++) {
          var ad = records[i].addedNodes, rm = records[i].removedNodes, j;
          for (j = 0; j < ad.length; j++) if (isIconNode(ad[j])) { schedule(); return; }
          for (j = 0; j < rm.length; j++) if (isIconNode(rm[j])) { schedule(); return; }
        }
      });
      ['homePages', 'dockApps'].forEach(function (id) {
        var e = D.getElementById(id);
        if (e) mo.observe(e, { childList: true });   /* 只监听直接子节点重建，静止零工作 */
      });
    } catch (e) {}
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
