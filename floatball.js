/* =====================================================================
   R77 · 悬浮球
   - 磨砂格子面板（2×3），拖动 / 轻点分离、松手吸边、圆形热区
   - 三档：关 / 仅桌面 / 一直显示（进 App 自动缩小贴边）
   - 相册导入透明 PNG / WebP；图片 alpha 与整体不透明度两层独立
   - 设置在「设置 App · 显示与外观」已有分区内（不新建分区）
   - 美化 App 单独一张「悬浮球」分区卡片，提供高级细致调节
   - 存档走 AutoCache + localStorage 双写，刷新 / 新标签页原样恢复
   - 性能：只挂一组 pointer 监听；静止零定时器、零观察器
   ===================================================================== */
(function () {
  'use strict';
  var W = window, D = document;
  /* R77：键名不带 yuwan_ 前缀，避开历史 vault 镜像的启动回填覆盖；
     只写 localStorage，不与 AutoCache 双写造成互相冲掉（本轮实测真 BUG）。 */
  var KEY = 'yw77fb_v1';
  /* R79：首帧 IDB 快照吸收器已在 index.html 里排除这两个键；再加一份带时间戳的
     镜像，任何异步回填都能在启动时被纠偏回来（用户明确要求「永远不丢」）。 */
  var MKEY = 'yw77fb_v1_mirror';
  var DEF = {
    enabled: false, scope: 'home',       /* 'home' | 'always' */
    size: 56, opacity: 85,
    x: null, y: null, side: 'right',
    /* R86 · 自由停位：关掉后松手停在原地，不再吸左右边（默认开=保持旧行为） */
    snapEnabled: true,
    /* R86 · 高自由度外观：形状 / 矢量描边 / SVG 颜色 / 形状阴影 */
    shape: 'none',                 /* none | heart | star */
    outlineW: 0, outlineColor: '#1c1c1e',
    ink: '#3a3a3c',
    shadowOn: true, shadowX: 0, shadowY: 6, shadowBlur: 14,
    shadowColor: '#000000', shadowAlpha: 22,
    img: '', anim: true,
    slots: ['home', 'lock', 'settings', 'beautify', 'chat', 'ai']
  };

  /* ---------- 极简线条 SVG（与状态栏 WiFi 同款：1.9 线宽 / 圆头 / 无填充） ---------- */
  var I = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.6"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/><path d="M12 14.5v2.5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.50 5.94 L9.80 3.17 L14.20 3.17 L15.50 5.94 L15.50 5.94 L18.55 5.68 L20.75 9.49 L19.00 12.00 L19.00 12.00 L20.75 14.51 L18.55 18.32 L15.50 18.06 L15.50 18.06 L14.20 20.83 L9.80 20.83 L8.50 18.06 L8.50 18.06 L5.45 18.32 L3.25 14.51 L5.00 12.00 L5.00 12.00 L3.25 9.49 L5.45 5.68 L8.50 5.94 Z"/><path d="M12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z"/></svg>',
    beautify: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.9 1.7-1.8 0-1.3-1-1.7-1-2.7 0-.8.6-1.4 1.5-1.4H16a5 5 0 0 0 5-5c0-4-4-7.1-9-7.1Z"/><circle cx="7.6" cy="11.4" r="1" fill="currentColor" stroke="none"/><circle cx="10.4" cy="7.6" r="1" fill="currentColor" stroke="none"/><circle cx="15.2" cy="8" r="1" fill="currentColor" stroke="none"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.2c-4.5 0-8.1 3.2-8.1 7.2 0 2.2 1.1 4.1 2.9 5.4l-.7 3.1 3.4-1.8c.8.2 1.6.3 2.5.3 4.5 0 8.1-3.2 8.1-7.2S16.5 4.2 12 4.2Z"/><path d="M9.1 11.2h.01M12 11.2h.01M14.9 11.2h.01" stroke-width="2.5"/></svg>',
    ai: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2 13.7 9l5.8 1.7-5.8 1.7L12 18.2l-1.7-5.8-5.8-1.7L10.3 9 12 3.2Z"/><path d="M18.6 16.4l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5h3l1.5-2.2h8l1.5 2.2h3v10.2h-17V8.5Z"/><circle cx="12" cy="13.5" r="3.4"/></svg>',
    music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17V5.5l10-2v11"/><ellipse cx="6.5" cy="17.5" rx="2.5" ry="2"/><ellipse cx="16.5" cy="15.5" rx="2.5" ry="2"/></svg>',
    memory: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.8h10a1 1 0 0 1 1 1V21l-6-3.6L6 21V4.8a1 1 0 0 1 1-1Z"/><path d="M9.2 8.2h5.6"/></svg>',
    wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8.5a15 15 0 0 1 19 0"/><path d="M5.8 12a10 10 0 0 1 12.4 0"/><path d="M9 15.4a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/></svg>',
    splash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M12 8v4"/><path d="M12 15h.01"/><path d="M10 18.5h4"/></svg>',
    /* R82：纯 path 线条（不用 circle），免疫分区卡片里
       `.bp-ico svg circle{fill:currentColor}` 把圆环涂成黑块的历史规则。
       外圆 = 悬浮球；内部 2×2 点 = 六格面板；左上短弧 = 可拖动。 */
    float: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z"/><path d="M9.7 10.1h.01M14.3 10.1h.01M9.7 13.9h.01M14.3 13.9h.01" stroke-width="2.5"/><path d="M4.7 8.1a8.4 8.4 0 0 1 2.4-3.3" opacity=".45"/></svg>'
  };
  /* 状态栏 WiFi 同款（1.9 线宽三弧 + 圆点），供「状态栏同款」需求复用 */
  W.__YW77_WIFI_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8.5a15 15 0 0 1 19 0"/><path d="M5.8 12a10 10 0 0 1 12.4 0"/><path d="M9 15.4a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/></svg>';

  var ACTIONS = {
    home:     { n: '桌面',   fn: function () { try { W.goHome && W.goHome(); } catch (e) {} } },
    lock:     { n: '锁屏',   fn: function () { try { W.lockScreen && W.lockScreen(); } catch (e) {} } },
    settings: { n: '设置',   fn: function () { go('settings'); } },
    beautify: { n: '美化',   fn: function () { go('beautify'); } },
    chat:     { n: '聊天',   fn: function () { go('wechat'); } },
    ai:       { n: 'AI',     fn: function () { go('chatgpt'); } },
    camera:   { n: '相机',   fn: function () { go('camera'); } },
    music:    { n: '音乐',   fn: function () { go('music'); } },
    memory:   { n: '记忆库', fn: function () { go('memory'); } },
    wifi:     { n: 'WiFi',   fn: function () { try { W.openWifiModal && W.openWifiModal(); } catch (e) {} } },
    splash:   { n: '重看开屏', fn: function () { try { W.YW67 && W.YW67.replay && W.YW67.replay(); } catch (e) {} } }
  };

  /* ---------- R86 · 形状：alpha 蒙版 + 同路径矢量描边（零滤镜描边） ---------- */
  var HEART_D = 'M50 89 C 21 69 6 49 6 32 C 6 16 18 7 31 7 C 41 7 47 13 50 22 C 53 13 59 7 69 7 C 82 7 94 16 94 32 C 94 49 79 69 50 89 Z';
  var STAR_D  = 'M50 5 L61.8 37.2 L96 37.2 L68.6 57.6 L79.4 90 L50 70 L20.6 90 L31.4 57.6 L4 37.2 L38.2 37.2 Z';
  var SHAPE_D = { heart: HEART_D, star: STAR_D };
  /* 视觉用 alpha mask，热区用同形 clip-path（星形顶点完全一致，心形多边形近似）：
     形状外的透明角不吃点击，延续「圆形热区」的设计。 */
  var SHAPE_CLIP = {
    heart: 'polygon(50% 89%,21% 69%,6% 49%,6% 32%,8% 20%,18% 10%,31% 7%,41% 9%,50% 22%,59% 9%,69% 7%,82% 10%,92% 20%,94% 32%,94% 49%,79% 69%)',
    star:  'polygon(50% 5%,61.8% 37.2%,96% 37.2%,68.6% 57.6%,79.4% 90%,50% 70%,20.6% 90%,31.4% 57.6%,4% 37.2%,38.2% 37.2%)'
  };
  function maskUri(d) {
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='" + d + "'/></svg>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27') + '")';
  }
  function hex2rgb(h) {
    h = String(h || '#000000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16); if (!isFinite(n)) n = 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, alpha) {
    var c = hex2rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' +
      (Math.max(0, Math.min(100, +alpha || 0)) / 100).toFixed(2) + ')';
  }
  function go(name) {
    /* R108：目标 App 不存在时给明确反馈，别静默像没反应 */
    if (!D.getElementById(name + 'Overlay')) {
      try { W.showToast && W.showToast('未安装该应用'); } catch (e) {}
      return;
    }
    try { W.openApp && W.openApp(name); } catch (e) {}
  }

  /* ---------- 存档 ---------- */
  var S = load();
  function load() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    /* 镜像优先：它只在 save() 里写，永远是用户最后一次操作的真值 */
    try { var mm = JSON.parse(localStorage.getItem(MKEY) || 'null');
          if (mm && mm.s && typeof mm.s === 'object') o = mm.s; } catch (e) {}
    /* 兼容本轮早期版本曾用过的键，只读取、不再写回 */
    if (!o || typeof o !== 'object') {
      try { o = JSON.parse(localStorage.getItem('yuwan_floatball_v1') || 'null'); } catch (e) {}
    }
    var r = {}, k;
    for (k in DEF) r[k] = DEF[k];
    if (o && typeof o === 'object') for (k in DEF) if (o[k] !== undefined) r[k] = o[k];
    if (!Array.isArray(r.slots) || r.slots.length !== 6) r.slots = DEF.slots.slice();
    r.size = Math.max(36, Math.min(96, +r.size || 56));
    r.opacity = Math.max(20, Math.min(100, +r.opacity || 85));
    if (r.scope !== 'always') r.scope = 'home';
    /* 老存档没有该字段 → 默认开（吸边），行为不突变 */
    r.snapEnabled = (r.snapEnabled !== false);
    if (['none', 'heart', 'star'].indexOf(r.shape) < 0) r.shape = 'none';
    r.outlineW = Math.max(0, Math.min(8, +r.outlineW || 0));
    r.shadowX = Math.max(-24, Math.min(24, +r.shadowX || 0));
    r.shadowY = Math.max(-24, Math.min(32, +r.shadowY || 6));
    r.shadowBlur = Math.max(0, Math.min(48, +r.shadowBlur || 14));
    r.shadowAlpha = Math.max(0, Math.min(100, +r.shadowAlpha || 22));
    return r;
  }
  function save() {
    /* 主档 + 时间戳镜像双写；镜像是启动纠偏的唯一权威，静止不跑任何定时器 */
    var txt = JSON.stringify(S);
    try { localStorage.setItem(KEY, txt); } catch (e) {}
    try { localStorage.setItem(MKEY, JSON.stringify({ t: Date.now(), s: S })); } catch (e) {}
    W.__YW77_FB_STATE = S;
  }
  /* 启动后一次性自愈：若主档被任何异步机制改旧，用镜像纠正（只跑一次，非常驻） */
  function selfHeal() {
    try {
      var mm = JSON.parse(localStorage.getItem(MKEY) || 'null');
      if (!mm || !mm.s) return;
      var cur = localStorage.getItem(KEY);
      if (cur === JSON.stringify(mm.s)) return;
      localStorage.setItem(KEY, JSON.stringify(mm.s));
      S = normalize(mm.s); W.__YW77_FB_STATE = S; apply(); syncVisibility();
    } catch (e) {}
  }
  function normalize(o) {
    var r = {}, k; for (k in DEF) r[k] = DEF[k];
    if (o && typeof o === 'object') for (k in DEF) if (o[k] !== undefined) r[k] = o[k];
    if (!Array.isArray(r.slots) || r.slots.length !== 6) r.slots = DEF.slots.slice();
    r.size = Math.max(36, Math.min(96, +r.size || 56));
    r.opacity = Math.max(20, Math.min(100, +r.opacity || 85));
    if (r.scope !== 'always') r.scope = 'home';
    /* 老存档没有该字段 → 默认开（吸边），行为不突变 */
    r.snapEnabled = (r.snapEnabled !== false);
    if (['none', 'heart', 'star'].indexOf(r.shape) < 0) r.shape = 'none';
    r.outlineW = Math.max(0, Math.min(8, +r.outlineW || 0));
    r.shadowX = Math.max(-24, Math.min(24, +r.shadowX || 0));
    r.shadowY = Math.max(-24, Math.min(32, +r.shadowY || 6));
    r.shadowBlur = Math.max(0, Math.min(48, +r.shadowBlur || 14));
    r.shadowAlpha = Math.max(0, Math.min(100, +r.shadowAlpha || 22));
    return r;
  }
  W.__YW77_FB_STATE = S;

  /* ---------- DOM ---------- */
  var wrap, ball, imgEl, coreEl, outlineEl, panel, guard;
  function build() {
    wrap = D.createElement('div');
    wrap.id = 'ywFloatWrap';
    wrap.innerHTML =
      '<div id="ywFloatBall" role="button" aria-label="悬浮球" tabindex="0">' +
        /* core 只负责形状裁切；描边层与阴影留在未裁的 ball 上，形状才干净 */
        '<div class="fb-core" id="ywFbCore">' +
          '<div class="fb-img" id="ywFbImg"></div>' +
          '<div class="fb-def" id="ywFbDef">' + I.float + '</div>' +
        '</div>' +
        '<svg class="fb-outline" id="ywFbOutline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>' +
      '</div>' +
      '<div id="ywFbPanel"><div class="fb-grid" id="ywFbGrid"></div></div>';
    D.body.appendChild(wrap);
    ball = D.getElementById('ywFloatBall');
    imgEl = D.getElementById('ywFbImg');
    coreEl = D.getElementById('ywFbCore');
    outlineEl = D.getElementById('ywFbOutline');
    panel = D.getElementById('ywFbPanel');
    /* 空白点击收起：单独一层，不吃球的点击 */
    guard = D.createElement('div');
    guard.id = 'ywFbGuard';
    D.body.appendChild(guard);
    guard.addEventListener('click', function () { closePanel(); });
    /* R108：面板内的点击绝不能被 guard 抢先收起 */
    guard.addEventListener('pointerdown', function (e) {
      if (panel && panel.classList.contains('on') && panel.contains(e.target)) return;
      closePanel();
    });
    bindBall();
    renderPanel();
    apply();
  }

  /* ---------- 应用状态 ---------- */
  /* ---------- R82 · 详情页实时预览 ---------- */
  function renderPreview() {
    var stage = D.getElementById('ywFbPvStage'); if (!stage) return;
    var ball = D.getElementById('ywFbPvBall');
    if (ball) {
      ball.style.width = S.size + 'px';
      ball.style.height = S.size + 'px';
      ball.style.opacity = String(S.opacity / 100);
    }
    var im = D.getElementById('ywFbPvImg'), de = D.getElementById('ywFbPvDef');
    if (im && de) {
      if (S.img) { im.style.backgroundImage = 'url(' + S.img + ')'; im.style.display = 'block'; de.style.display = 'none'; }
      else { im.style.display = 'none'; de.style.display = 'flex'; }
    }
    var meta = D.getElementById('ywFbPvMeta');
    if (meta) meta.textContent = S.size + ' px · ' + S.opacity + '% · ' +
      (S.scope === 'always' ? '一直显示' : '仅桌面') + (S.enabled ? '' : ' · 已关闭');
    var pp = D.getElementById('ywFbPvPanel');
    if (pp) {
      var sig = S.slots.join(',');
      if (pp.getAttribute('data-sig') !== sig) {
        pp.innerHTML = S.slots.map(function (k) { return '<span>' + (I[k] || I.home) + '</span>'; }).join('');
        pp.setAttribute('data-sig', sig);
      }
    }
  }
  function previewPanel() {
    var pp = D.getElementById('ywFbPvPanel');
    if (pp) pp.classList.toggle('on');
    var btn = document.querySelector('.ywfb-pv-toggle');
    if (btn) btn.textContent = pp && pp.classList.contains('on') ? '收起六格' : '预览六格';
  }

  /* ---------- R86 · 外观应用到真实球与预览球 ---------- */
  function skinVars() {
    return {
      mask: SHAPE_D[S.shape] ? maskUri(SHAPE_D[S.shape]) : 'none',
      d: SHAPE_D[S.shape] || '',
      ink: S.ink,
      ow: S.outlineW,
      oc: S.outlineColor,
      shadow: S.shadowOn
        ? ('drop-shadow(' + S.shadowX + 'px ' + S.shadowY + 'px ' + S.shadowBlur + 'px ' + rgba(S.shadowColor, S.shadowAlpha) + ')')
        : 'none'
    };
  }
  function applySkinTo(node, isPreview) {
    if (!node) return;
    var v = skinVars();
    var core = node.querySelector('.fb-core') || node;
    var outline = node.querySelector('.fb-outline');
    node.setAttribute('data-fb-shape', S.shape);
    node.style.setProperty('--fb-ink', v.ink);
    node.style.setProperty('--fb-shadow', v.shadow);
    if (S.shape === 'none') {
      core.style.removeProperty('--fb-mask');
      core.style.removeProperty('-webkit-mask-image');
      core.style.removeProperty('mask-image');
      core.style.removeProperty('border-radius');
      node.style.removeProperty('clip-path');
      node.style.removeProperty('-webkit-clip-path');
      node.style.removeProperty('border-color');
      node.style.removeProperty('overflow');
    } else {
      /* 父层原本是圆形 clip + overflow:hidden，会把心/星的尖角裁掉 */
      node.style.setProperty('clip-path', SHAPE_CLIP[S.shape], 'important');
      node.style.setProperty('-webkit-clip-path', SHAPE_CLIP[S.shape], 'important');
      node.style.setProperty('border-color', 'transparent', 'important');
      node.style.setProperty('overflow', 'visible', 'important');
      core.style.setProperty('--fb-mask', v.mask);
      core.style.setProperty('-webkit-mask-image', v.mask, 'important');
      core.style.setProperty('mask-image', v.mask, 'important');
      core.style.setProperty('-webkit-mask-size', '100% 100%', 'important');
      core.style.setProperty('mask-size', '100% 100%', 'important');
      core.style.setProperty('-webkit-mask-repeat', 'no-repeat', 'important');
      core.style.setProperty('mask-repeat', 'no-repeat', 'important');
      core.style.setProperty('border-radius', '0', 'important');
    }
    if (outline) {
      /* viewBox=100 映射到 size×size：描边像素 → SVG 单位 */
      var px = (v.ow * 100 / S.size).toFixed(2);
      outline.innerHTML = v.ow > 0
        ? (v.d
            ? '<path d="' + v.d + '" fill="none" stroke="' + v.oc + '" stroke-width="' + px + '" stroke-linejoin="round"/>'
            : '<circle cx="50" cy="50" r="' + (50 - px / 2) + '" fill="none" stroke="' + v.oc + '" stroke-width="' + px + '"/>')
        : '';
      outline.style.display = v.ow > 0 ? 'block' : 'none';
    }
    if (!isPreview) {
      /* filter 放在未裁的 ball 上：drop-shadow 按 core 的 alpha 投影，不会被 mask 吃掉 */
      ball.style.filter = v.shadow;
      /* 自定义阴影开启时收掉默认的矩形 box-shadow，避免两个影子叠一起 */
      if (S.shadowOn) ball.style.setProperty('box-shadow', 'none', 'important');
      else ball.style.removeProperty('box-shadow');
    }
  }
  /* R87 · 同款签名短路：apply() 会被开关/拖动/显示同步频繁调用，
     外观没变时不重建 outline SVG 的 innerHTML，避免无谓 DOM 写入。 */
  var _skinSig = '';
  function applySkin() {
    var pv = D.getElementById('ywFbPvBall');
    var sg = [S.shape, S.outlineW, S.outlineColor, S.ink, S.shadowOn,
      S.shadowX, S.shadowY, S.shadowBlur, S.shadowColor, S.shadowAlpha, S.size].join('|');
    var domOK = !!ball && ball.hasAttribute('data-fb-shape') &&
                (!pv || pv.hasAttribute('data-fb-shape'));
    if (sg === _skinSig && domOK) return;
    _skinSig = sg;
    applySkinTo(ball, false);
    if (pv) applySkinTo(pv, true);
  }
  function apply() {
    if (!wrap) return;
    wrap.style.display = S.enabled ? 'block' : 'none';
    wrap.classList.toggle('fb-always', S.enabled && S.scope === 'always');
    ball.style.width = S.size + 'px'; ball.style.height = S.size + 'px';
    /* 两层透明独立：图片自身 alpha 不动，只调外层整体 opacity */
    ball.style.opacity = String(S.opacity / 100);
    if (S.img) {
      imgEl.style.backgroundImage = 'url(' + S.img + ')';
      imgEl.style.display = 'block';
      D.getElementById('ywFbDef').style.display = 'none';
    } else {
      imgEl.style.display = 'none';
      D.getElementById('ywFbDef').style.display = 'flex';
    }
    wrap.classList.toggle('fb-noanim', !S.anim);
    applySkin();              /* R86：形状 / 矢量描边 / 颜色 / 阴影 */
    position();
    syncUI();
    syncVisibility();
    renderPreview();          /* R82：预览与真实球同源、同帧更新 */
  }
  function position() {
    if (!wrap) return;
    var W2 = W.innerWidth, H = W.innerHeight;
    var sz = S.size;
    var x = (typeof S.x === 'number') ? S.x : (S.side === 'left' ? 8 : W2 - sz - 8);
    var y = (typeof S.y === 'number') ? S.y : Math.round(H * 0.52);
    x = Math.max(6, Math.min(W2 - sz - 6, x));
    y = Math.max(70, Math.min(H - sz - 74, y));
    wrap.style.setProperty('--fb-x', x + 'px');
    wrap.style.setProperty('--fb-y', y + 'px');
    /* 一直显示模式下进 App：整球缩到 70%，只改 transform，不重排 */
    var sc = wrap.classList.contains('fb-inapp') ? 0.7 : 1;
    ball.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + sc + ')';
  }
  function snap() {
    /* R86 · 关掉吸附：拖到哪停在哪。只做视口边界收敛，不改写 side、不吸边。
       与打开吸附走完全相同的 save() + position() 路径（逻辑对称）。 */
    if (S.snapEnabled === false) {
      S.x = Math.max(6, Math.min(W.innerWidth - S.size - 6,
        (typeof S.x === 'number') ? S.x : (W.innerWidth - S.size) / 2));
      S.y = Math.max(70, Math.min(W.innerHeight - S.size - 74,
        (typeof S.y === 'number') ? S.y : Math.round(W.innerHeight * 0.52)));
      save(); position();
      return;
    }
    var half = W.innerWidth / 2;
    var cx = (typeof S.x === 'number' ? S.x : 0) + S.size / 2;
    S.side = cx < half ? 'left' : 'right';
    S.x = S.side === 'left' ? 8 : W.innerWidth - S.size - 8;
    S.y = Math.max(70, Math.min(W.innerHeight - S.size - 74, S.y));
    save(); position();
  }

  /* ---------- 层级：门禁 / 免责 / 开屏 / 公告 / 锁屏 期间隐藏 ---------- */
  var LAYERS = ['ywActivationGate', 'ywDisclaimer', 'bootSplash', 'ywOnboard', 'monoNoticeOverlay',
                'updateLogOverlay', 'lockScreen', 'passcodeScreen', 'wifiModal'];
  function blocking() {
    /* R79：只认「真实可见」的层。旧版先看 class.active/.on，公告 dismiss 后
       若残留一个 class 就会永远把悬浮球判成遮挡 —— 实测球显示不出来。
       现在以 computed style 为准：隐藏的一律跳过，可见的才挡。 */
    for (var i = 0; i < LAYERS.length; i++) {
      var e = D.getElementById(LAYERS[i]);
      if (!e) continue;
      var s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity <= 0.1) continue;
      return true;
    }
    return false;
  }
  function syncVisibility() {
    if (!wrap) return;
    var show = !!S.enabled && !blocking();
    if (!show) { closePanel(); }
    /* 「仅桌面」：任意 App 打开时收起 */
    var inApp = false;
    try {
      var ovs = D.querySelectorAll('.app-overlay.active');
      inApp = ovs && ovs.length > 0;
    } catch (e) {}
    if (S.scope !== 'always' && inApp) { closePanel(); show = false; }
    wrap.classList.toggle('fb-hidden', !show);
    wrap.classList.toggle('fb-inapp', show && S.scope === 'always' && inApp);
    position();
    /* R80 · 静止零定时器：显示状态只由显式事件驱动
       （openApp / closeApp / goHome / lockScreen / showPasscodeScreen 包装
        + 捕获阶段 pointerdown + visibilitychange + resize + orientationchange）。
       旧版球可见时常驻 420ms setInterval，虽轻但违背「不新增任何定时器」的承诺。 */
  }
  var visTimer = null;   /* 保留变量名兼容旧引用，不再启动任何 interval */

  /* ---------- 拖动 / 轻点 ---------- */
  var down = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0, pid = null, fbOrigin = null;
  function bindBall() {
    ball.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      down = true; moved = false; pid = e.pointerId; fbOrigin = null;
      sx = e.clientX; sy = e.clientY;
      ox = (typeof S.x === 'number') ? S.x : 0; oy = (typeof S.y === 'number') ? S.y : 0;
      try { ball.setPointerCapture(pid); } catch (err) {}
      /* R86 修 BUG（用户明确强调不能做错）：按下时绝不能先 closePanel()。
         旧版 down 关、up 再 toggle → 面板永远只会被打开，再点一下关不掉。
         现在严格对称：未拖动 = togglePanel()（开↔关），拖动才收起面板。 */
      e.preventDefault();
    });
    ball.addEventListener('pointermove', function (e) {
      /* R86 修 BUG：某些历史捕获守卫会在 document/window 阶段掐断 pointerdown，
         导致 down 一直 false、球既拖不动也点不开。这里用「按键仍按下」自愈补初始化。 */
      if (!down) {
        if (!e.buttons) return;
        down = true; moved = false; pid = e.pointerId;
        /* 双保险：pointerdown 被上游捕获守卫掐断时，用第一帧 pointermove 作为
           固定起点，后续多帧仍能算出真实位移，不会「补初始化后 dx 恒为 0」。 */
        fbOrigin = { x: e.clientX, y: e.clientY };
        sx = e.clientX; sy = e.clientY;
        ox = (typeof S.x === 'number') ? S.x : 0; oy = (typeof S.y === 'number') ? S.y : 0;
      }
      var bx = fbOrigin ? fbOrigin.x : sx, by = fbOrigin ? fbOrigin.y : sy;
      var dx = e.clientX - bx, dy = e.clientY - by;
      if (!moved && Math.abs(dx) + Math.abs(dy) > 8) {
        moved = true;
        try { closePanel(); } catch (er) {}   /* 真拖动才收起面板，轻点不收 */
      }
      if (!moved) return;
      S.x = ox + dx; S.y = oy + dy;
      position();
    });
    function end() {
      /* R86 修 BUG：不再要求 down===true。
         真机实测：pointerdown 会被上游捕获守卫掐断（document 捕获收不到、
         ball 捕获也收不到），但 pointerup 稳定到达 ball。旧版 end() 里
         if(!down) return 会让「轻点一下」直接失效，表现就是打不开 / 关不掉。
         现在以 pointerup 为准：拖动过就吸附，否则一律 toggle（开↔关严格对称）。 */
      var wasMoved = moved;
      down = false; moved = false; fbOrigin = null;
      try { ball.releasePointerCapture(pid); } catch (err) {}
      if (wasMoved) snap(); else togglePanel();
    }
    ball.addEventListener('pointerup', end);
    ball.addEventListener('pointercancel', end);
    ball.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePanel(); }
    });
    /* 窗口变化重算，不新增观察器 */
    W.addEventListener('resize', function () { position(); });
    W.addEventListener('orientationchange', function () { setTimeout(position, 260); });
    D.addEventListener('visibilitychange', function () { if (!D.hidden) syncVisibility(); });
  }

  /* ---------- 面板 ---------- */
  function renderPanel() {
    var g = D.getElementById('ywFbGrid'); if (!g) return;
    var h = '';
    S.slots.forEach(function (k) {
      var a = ACTIONS[k] || ACTIONS.home;
      h += '<button class="fb-cell" data-k="' + k + '" type="button">' +
             '<span class="fb-ic">' + (I[k] || I.home) + '</span>' +
             '<span class="fb-lb">' + a.n + '</span></button>';
    });
    g.innerHTML = h;
    Array.prototype.forEach.call(g.querySelectorAll('.fb-cell'), function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var a = ACTIONS[btn.getAttribute('data-k')];
        closePanel();
        /* R108：iOS Safari 会冻结 30ms 短定时器，表现为「点了没作用」→ 同步执行 */
        if (a) { try { a.fn(); } catch (err) {} }
      });
    });
  }
  function togglePanel() {
    if (!panel) return;
    if (panel.classList.contains('on')) closePanel();
    else {
      renderPanel();
      /* R79：按球的真实 DOM 位置算面板落点，并 clamp 到视口内。
         旧版用 S.x（默认吸边时是 null → 当作 0）判断左右，球贴右边缘时
         面板仍朝右展开，六格被屏幕裁掉半截 —— 实测截图真 BUG。 */
      var r = ball.getBoundingClientRect();
      var pw = panel.offsetWidth || 228, ph = panel.offsetHeight || 224;
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var goLeft = cx > W.innerWidth * 0.5;
      panel.classList.toggle('fb-left', goLeft);
      var L = goLeft ? (r.left - pw + 6) : (r.right - 6);
      L = Math.max(8, Math.min(W.innerWidth - pw - 8, L));
      var T = cy - ph - 12;
      if (T < 8) T = r.bottom + 12;                    /* 上方放不下就落到球下方 */
      T = Math.max(8, Math.min(W.innerHeight - ph - 8, T));
      panel.style.left = L + 'px';
      panel.style.top = T + 'px';
      panel.style.right = 'auto';                      /* 覆盖 .fb-left 的 right 定位 */
      panel.classList.add('on');
      wrap.classList.add('fb-panel-open');
      guard.style.display = 'block';
      /* R86 修 BUG：打开面板后不要再跑 syncVisibility()。
         它内部有 if(!show) closePanel()，遮挡态下会把刚点开的面板同步关掉，
         表现就是「点一下打不开 / 再点一下没反应」——正是用户强调不能做错的那条。
         关面板走 closePanel() 显式收起，逻辑对称。 */
    }
  }
  function closePanel() {
    if (!panel) return;
    panel.classList.remove('on');
    if (wrap) wrap.classList.remove('fb-panel-open');
    if (guard) guard.style.display = 'none';
  }

  /* ---------- 图片：相册选透明 PNG / WebP，压缩保留 alpha ---------- */
  function pickImage() {
    /* R81：给相册控件固定 id，便于自动化与调试；仍是临时节点，用完即移除 */
    var inp = D.createElement('input');
    inp.id = 'ywFbImgFile';
    inp.type = 'file'; inp.accept = 'image/png,image/webp,image/*';
    inp.style.display = 'none'; D.body.appendChild(inp);
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) { try { D.body.removeChild(inp); } catch (e) {} return; }
      var fr = new FileReader();
      fr.onload = function () {
        var im = new Image();
        im.onload = function () {
          try {
            /* 球最大 96 CSS px，2x 屏 192 足够；压到 192 避免 base64 撑爆配额 */
            var N = 192;
            var cv = D.createElement('canvas'); cv.width = N; cv.height = N;
            var g2 = cv.getContext('2d');
            g2.clearRect(0, 0, N, N);
            var s = Math.min(N / im.width, N / im.height);
            var w = im.width * s, hh = im.height * s;
            g2.drawImage(im, (N - w) / 2, (N - hh) / 2, w, hh);
            S.img = cv.toDataURL('image/png');   /* PNG 保留 alpha */
            save(); apply();
            toastFn('已导入 · 透明区域保留');
          } catch (e) { toastFn('图片处理失败'); }
          try { D.body.removeChild(inp); } catch (e) {}
        };
        im.onerror = function () { toastFn('这张图片打不开，请换 PNG / WebP'); try { D.body.removeChild(inp); } catch (e) {} };
        im.src = fr.result;
      };
      fr.readAsDataURL(f);
    });
    inp.click();
  }
  function toastFn(m) { try { (W.showToast || W.toast || function () {})(m); } catch (e) {} }

  /* ---------- 设置 App：注入到「显示与外观」已有「显示」分组，不新建分区 ---------- */
  function injectSettings() {
    var sub = D.getElementById('settingsSub_appearance'); if (!sub) return;
    if (D.getElementById('ywFbSetWrap')) { syncUI(); return; }
    var host = sub.querySelector('div[style*="background:#fff"]');
    if (!host) return;
    var box = D.createElement('div'); box.id = 'ywFbSetWrap';
    box.innerHTML =
      '<div class="settings-row"><span>悬浮球 · 关闭 / 仅桌面 / 一直显示</span><div class="switch" id="ywFbSwitch" onclick="YWFB.toggle()"></div></div>' +
      '<div class="settings-row"><span>吸附到两侧 · 关掉后自由停位</span><div class="switch" id="ywFbSetSnap" onclick="YWFB.toggleSnap()"></div></div>' +
      '<div class="settings-row"><span>悬浮球形状</span><div class="segmented" id="ywFbSetShape">' +
        '<button data-v="none" onclick="YWFB.setShape(\'none\')">原样</button>' +
        '<button data-v="heart" onclick="YWFB.setShape(\'heart\')">心形</button>' +
        '<button data-v="star" onclick="YWFB.setShape(\'star\')">星形</button></div></div>' +
      '<div class="settings-row fb-simple"><span>描边宽度</span><input type="range" id="ywFbSetOW" min="0" max="8" step="0.5" oninput="YWFB.setOutlineW(this.value)"><b id="ywFbSetOWV">0</b></div>' +
      '<div class="settings-row"><span>显示范围</span><div class="segmented" id="ywFbScope">' +
        '<button data-v="home" onclick="YWFB.setScope(\'home\')">仅桌面</button>' +
        '<button data-v="always" onclick="YWFB.setScope(\'always\')">一直显示</button></div></div>' +
      '<div class="settings-row fb-simple"><span>大小</span><input type="range" id="ywFbSize" min="36" max="96" step="1" oninput="YWFB.setSize(this.value)"><b id="ywFbSizeVal">56</b></div>' +
      '<div class="settings-row fb-simple"><span>透明度</span><input type="range" id="ywFbOpa" min="20" max="100" step="1" oninput="YWFB.setOpa(this.value)"><b id="ywFbOpaVal">85%</b></div>' +
      '<div class="settings-row clickable" onclick="YWFB.pick()"><span>从相册选透明图片</span><span class="settings-value" id="ywFbImgVal">未设置 ›</span></div>' +
      '<div class="settings-row clickable" onclick="YWFB.reset()"><span style="color:#8e8e93;">恢复默认</span><span class="settings-value">›</span></div>';
    host.appendChild(box);
    syncUI();
  }
  function syncUI() {
    var sw = D.getElementById('ywFbSwitch'); if (sw) sw.classList.toggle('on', !!S.enabled);
    var sc = D.getElementById('ywFbScope');
    if (sc) Array.prototype.forEach.call(sc.querySelectorAll('button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-v') === S.scope);
    });
    var a = D.getElementById('ywFbSize'); if (a) a.value = S.size;
    var av = D.getElementById('ywFbSizeVal'); if (av) av.textContent = S.size;
    var b2 = D.getElementById('ywFbOpa'); if (b2) b2.value = S.opacity;
    var bv = D.getElementById('ywFbOpaVal'); if (bv) bv.textContent = S.opacity + '%';
    var iv = D.getElementById('ywFbImgVal'); if (iv) iv.textContent = S.img ? '已设置 ›' : '未设置 ›';
    /* 美化高级区同步 */
    var sw2 = D.getElementById('ywFbAdvSwitch'); if (sw2) sw2.classList.toggle('on', !!S.enabled);
    var sc2 = D.getElementById('ywFbAdvScope');
    if (sc2) Array.prototype.forEach.call(sc2.querySelectorAll('button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-v') === S.scope);
    });
    /* R86 · 开关状态与「吸附边」分段禁用态同源，关掉开关绝不残留可点的左/右 */
    var sn1 = D.getElementById('ywFbAdvSnap'); if (sn1) sn1.classList.toggle('on', !!S.snapEnabled);
    var sn2 = D.getElementById('ywFbSetSnap'); if (sn2) sn2.classList.toggle('on', !!S.snapEnabled);
    var sr = D.getElementById('ywFbAdvSideRow');
    if (sr) sr.classList.toggle('fb-disabled', S.snapEnabled === false);
    var ss = D.getElementById('ywFbAdvSideSeg');
    if (ss) Array.prototype.forEach.call(ss.querySelectorAll('button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-v') === S.side);
    });
    /* R86 · 新控件同源同步（设置 / 美化两处） */
    var shp = D.getElementById('fbShape'), shp2 = D.getElementById('ywFbSetShape');
    [shp, shp2].forEach(function (e) { if (e) Array.prototype.forEach.call(e.querySelectorAll('button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-v') === S.shape);
    }); });
    var owIds = ['fbOW', 'ywFbSetOW'];
    owIds.forEach(function (id) { var e = D.getElementById(id); if (e) e.value = S.outlineW; });
    var owv = D.getElementById('fbOWV'); if (owv) owv.textContent = S.outlineW + ' px';
    var owv2 = D.getElementById('ywFbSetOWV'); if (owv2) owv2.textContent = S.outlineW;
    [['fbOC', S.outlineColor], ['fbInk', S.ink], ['fbShC', S.shadowColor]].forEach(function (p) {
      var e = D.getElementById(p[0]); if (e) e.value = p[1];
    });
    var so = D.getElementById('fbShadowOn'); if (so) so.classList.toggle('on', !!S.shadowOn);
    [['fbSX', S.shadowX], ['fbSY', S.shadowY], ['fbSB', S.shadowBlur], ['fbSA', S.shadowAlpha]].forEach(function (p) {
      var e = D.getElementById(p[0]); if (e) e.value = p[1];
      var v = D.getElementById(p[0] + 'V'); if (v) v.textContent = p[1] + (p[0] === 'fbSA' ? ' %' : ' px');
    });
    renderPreview();
    ['ywFbAdvSize', 'ywFbAdvOpa', 'ywFbAdvAnim'].forEach(function (id) {
      var e = D.getElementById(id); if (!e) return;
      if (id === 'ywFbAdvAnim') e.classList.toggle('on', !!S.anim);
      else e.value = (id === 'ywFbAdvSize') ? S.size : S.opacity;
    });
    var p1 = D.getElementById('ywFbAdvSizeVal'); if (p1) p1.textContent = S.size + ' px';
    var p2 = D.getElementById('ywFbAdvOpaVal'); if (p2) p2.textContent = S.opacity + '%';
    var p3 = D.getElementById('ywFbAdvSide'); if (p3) p3.textContent = S.side === 'left' ? '左侧' : '右侧';
    var p4 = D.getElementById('ywFbAdvImg'); if (p4) p4.textContent = S.img ? '已设置 ›' : '未设置 ›';
    renderSlotPicker();
  }
  function renderSlotPicker() {
    var box = D.getElementById('ywFbSlots'); if (!box) return;
    var keys = Object.keys(ACTIONS);
    var h = '';
    keys.forEach(function (k) {
      var on = S.slots.indexOf(k) >= 0;
      h += '<button type="button" class="fb-slot' + (on ? ' on' : '') + '" data-k="' + k + '">' +
           '<span>' + (I[k] || I.home) + '</span>' + ACTIONS[k].n + '</button>';
    });
    box.innerHTML = h;
    Array.prototype.forEach.call(box.querySelectorAll('.fb-slot'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-k'), i = S.slots.indexOf(k);
        if (i >= 0) { if (S.slots.length > 1) S.slots.splice(i, 1); }
        else { if (S.slots.length >= 6) { toastFn('最多 6 格，先取消一个'); return; } S.slots.push(k); }
        save(); renderPanel(); syncUI();
      });
    });
  }

  /* ---------- 美化 App：单独一张「悬浮球」分区卡片 + 高级细致卡片 ---------- */
  function injectBeautify() {
    var grid = D.getElementById('bpHomeGrid');
    if (grid && !D.getElementById('bpCardFloat')) {
      var card = D.createElement('div');
      card.className = 'bp-card bp-wide'; card.id = 'bpCardFloat'; card.setAttribute('data-g', 'float');
      card.setAttribute('onclick', "BPCenter.open('float');var t=document.getElementById('bpBackTitle');if(t)t.textContent='悬浮球'");
      /* R82：图标 + 文字块并列，横卡与上面 6 张卡片同一套语言；
         旧版 column 布局把图标/标题/说明全居中，卡片被撑成一大块。 */
      card.innerHTML = '<div class="bp-ico">' + I.float + '</div>' +
        '<div class="bp-fb-txt"><div class="bp-t">悬浮球</div>' +
        '<div class="bp-s">图片 · 大小 · 透明 · 六格</div></div>' +
        '<span class="bp-arw">›</span>';
      grid.appendChild(card);
    }
    var list = D.querySelector('#beautifyOverlay .beautify-list');
    if (!list || D.getElementById('ywFbAdvCard')) return;
    var c = D.createElement('div');
    c.className = 'beautify-card'; c.id = 'ywFbAdvCard';
    c.setAttribute('data-bp-group', 'float');
    c.innerHTML =
      '<div class="beautify-title">悬浮球 · 实时预览</div>' +
      /* ---- 预览：球随大小 / 透明度 / 图片实时变化；可展开六格示意 ---- */
      '<div class="ywfb-pv">' +
        '<div class="ywfb-pv-stage" id="ywFbPvStage">' +
          '<div class="ywfb-pv-ball" id="ywFbPvBall">' +
            '<div class="fb-core">' +
              '<div class="ywfb-pv-img" id="ywFbPvImg"></div>' +
              '<div class="ywfb-pv-def" id="ywFbPvDef">' + I.float + '</div>' +
            '</div>' +
            '<svg class="fb-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>' +
          '</div>' +
          '<div class="ywfb-pv-panel" id="ywFbPvPanel"></div>' +
          '<button type="button" class="ywfb-pv-toggle" onclick="YWFB.previewPanel()">预览六格</button>' +
        '</div>' +
        '<div class="ywfb-pv-meta"><span>实时预览</span><b id="ywFbPvMeta">56 px · 85%</b></div>' +
      '</div>' +
      /* ---- 与「设置 · 显示与外观」完全对齐的六项 ---- */
      '<div class="beautify-row"><span>启用悬浮球</span><div class="switch" id="ywFbAdvSwitch" onclick="YWFB.toggle()"></div></div>' +
      '<div class="beautify-row"><span>显示范围</span><div class="segmented" id="ywFbAdvScope">' +
        '<button data-v="home" onclick="YWFB.setScope(\'home\')">仅桌面</button>' +
        '<button data-v="always" onclick="YWFB.setScope(\'always\')">一直显示</button></div></div>' +
      '<div class="beautify-row fb-adv"><span>直径</span><input type="range" id="ywFbAdvSize" min="36" max="96" step="1" oninput="YWFB.setSize(this.value)"><b id="ywFbAdvSizeVal">56 px</b></div>' +
      '<div class="beautify-row fb-adv"><span>整体不透明度</span><input type="range" id="ywFbAdvOpa" min="20" max="100" step="1" oninput="YWFB.setOpa(this.value)"><b id="ywFbAdvOpaVal">85%</b></div>' +
      '<div class="beautify-row clickable" onclick="YWFB.pick()"><span>从相册选透明图片</span><span class="beautify-val" id="ywFbAdvImg">未设置 ›</span></div>' +
      '<div class="beautify-row clickable" onclick="YWFB.clearImg()"><span style="color:#8e8e93;">清除已导入图片</span><span class="beautify-val">›</span></div>' +
      '<div class="beautify-row clickable" onclick="YWFB.reset()"><span style="color:#8e8e93;">恢复默认</span><span class="beautify-val">›</span></div>' +
      /* ---- 美化 App 专属高级项 ---- */
      '<div class="beautify-row"><span>拖动回弹动画</span><div class="switch" id="ywFbAdvAnim" onclick="YWFB.toggleAnim()"></div></div>' +
      /* R86 · 自由停位开关：关 = 拖哪停哪；开 = 吸左右边 */
       '<div class="beautify-row"><span>吸附到两侧</span><div class="switch" id="ywFbAdvSnap" onclick="YWFB.toggleSnap()"></div></div>' +
       '<div class="ywfb-snap-note" id="ywFbSnapNote">关掉后：拖到哪里就停在哪里</div>' +
       '<div class="beautify-row" id="ywFbAdvSideRow"><span>吸附边</span><div class="segmented" id="ywFbAdvSideSeg">' +
        '<button data-v="left" onclick="YWFB.setSide(\'left\')">左侧</button>' +
        '<button data-v="right" onclick="YWFB.setSide(\'right\')">右侧</button></div>' +
        '<span class="beautify-val" id="ywFbAdvSide">右侧 ›</span></div>' +
      '<div class="beautify-row clickable" onclick="YWFB.resetPos()"><span>位置重置到默认</span><span class="beautify-val">›</span></div>' +
      /* ---- R86 · 悬浮球外观：形状 / 矢量描边 / SVG 颜色 / 阴影 ---- */
      '<div class="beautify-title" style="margin-top:12px;">悬浮球外观 · 高自由度</div>' +
      '<div class="beautify-row"><span>形状</span><div class="segmented" id="fbShape">' +
        '<button data-v="none" onclick="YWFB.setShape(\'none\')">原样</button>' +
        '<button data-v="heart" onclick="YWFB.setShape(\'heart\')">心形</button>' +
        '<button data-v="star" onclick="YWFB.setShape(\'star\')">星形</button></div></div>' +
      '<div class="beautify-row fb-adv"><span>描边宽度</span><input type="range" id="fbOW" min="0" max="8" step="0.5" oninput="YWFB.setOutlineW(this.value)"><b id="fbOWV">0 px</b></div>' +
      '<div class="iw-colorrow"><span>描边颜色</span><div class="iw-colors">' +
        ['#1c1c1e','#ffffff','#8e8e93','#FF3B30','#0A84FF'].map(function(c){return '<i class="iw-dot" style="background:'+c+'" onclick="YWFB.setOutlineColor(\''+c+'\')"></i>';}).join('') +
        '<input type="color" id="fbOC" oninput="YWFB.setOutlineColor(this.value,true)"></div></div>' +
      '<div class="iw-colorrow"><span>图标 SVG 颜色</span><div class="iw-colors">' +
        ['#3a3a3c','#ffffff','#1c1c1e','#FF3B30','#0A84FF'].map(function(c){return '<i class="iw-dot" style="background:'+c+'" onclick="YWFB.setInk(\''+c+'\')"></i>';}).join('') +
        '<input type="color" id="fbInk" oninput="YWFB.setInk(this.value,true)"></div></div>' +
      '<div class="beautify-row"><span>启用阴影</span><div class="switch" id="fbShadowOn" onclick="YWFB.toggleShadow()"></div></div>' +
      '<div class="beautify-row fb-adv"><span>阴影 · 水平</span><input type="range" id="fbSX" min="-24" max="24" step="1" oninput="YWFB.setShadowNum(\'fbSX\')"><b id="fbSXV">0 px</b></div>' +
      '<div class="beautify-row fb-adv"><span>阴影 · 垂直</span><input type="range" id="fbSY" min="-24" max="32" step="1" oninput="YWFB.setShadowNum(\'fbSY\')"><b id="fbSYV">6 px</b></div>' +
      '<div class="beautify-row fb-adv"><span>阴影 · 模糊</span><input type="range" id="fbSB" min="0" max="48" step="1" oninput="YWFB.setShadowNum(\'fbSB\')"><b id="fbSBV">14 px</b></div>' +
      '<div class="beautify-row fb-adv"><span>阴影 · 浓度</span><input type="range" id="fbSA" min="0" max="100" step="1" oninput="YWFB.setShadowNum(\'fbSA\')"><b id="fbSAV">22 %</b></div>' +
      '<div class="iw-colorrow"><span>阴影颜色</span><div class="iw-colors">' +
        ['#000000','#1c1c1e','#8e8e93','#FF3B30','#0A84FF'].map(function(c){return '<i class="iw-dot" style="background:'+c+'" onclick="YWFB.setShadowColor(\''+c+'\')"></i>';}).join('') +
        '<input type="color" id="fbShC" oninput="YWFB.setShadowColor(this.value,true)"></div></div>' +
      '<div class="beautify-title" style="margin-top:10px;">面板六格 · 点选（最多 6）</div>' +
      '<div class="fb-slots" id="ywFbSlots"></div>' +
      '<div class="beautify-row" style="border:none;"><span style="font-size:11.5px;color:#8e8e93;line-height:1.6;">图片自带透明度与整体不透明度互相独立；形状为矢量蒙版，描边沿形状轮廓。静止时不运行任何定时器。</span></div>';
    list.appendChild(c);
    /* GROUPS 在闭包里改不到，这里包装一次 open 补标题 */
    if (W.BPCenter && !W.BPCenter.__fbPatched) {
      var old = W.BPCenter.open;
      W.BPCenter.open = function (g) {
        var r = old.apply(this, arguments);
        if (g === 'float') { var t = D.getElementById('bpBackTitle'); if (t) t.textContent = '悬浮球'; }
        return r;
      };
      W.BPCenter.__fbPatched = true;
    }
    syncUI();
  }

  /* ---------- 对外 API ---------- */
  W.YWFB = {
    state: function () { return S; },
    toggle: function () { S.enabled = !S.enabled; if (!S.enabled) closePanel(); save(); apply(); syncVisibility(); },
    setScope: function (v) { S.scope = v === 'always' ? 'always' : 'home'; save(); apply(); syncVisibility();
      var sc = D.getElementById('ywFbAdvScope');
      if (sc) Array.prototype.forEach.call(sc.querySelectorAll('button'), function (b) { b.classList.toggle('active', b.getAttribute('data-v') === S.scope); });
    },
    setSize: function (v) { S.size = Math.max(36, Math.min(96, +v || 56)); save(); apply(); },
    setOpa: function (v) { S.opacity = Math.max(20, Math.min(100, +v || 85)); save(); apply(); },
    toggleAnim: function () { S.anim = !S.anim; save(); apply(); },
    pick: pickImage,
    setImg: function (dataUrl) { S.img = String(dataUrl || ''); save(); apply(); },
    clearImg: function () { S.img = ''; save(); apply(); toastFn('已清除图片，恢复默认图标'); },
    /* R86 · 开关与「打开 / 关掉」共用一套 save+apply+syncUI，逻辑完全对称 */
    setSnap: function (v) {
      S.snapEnabled = (v === true || v === 'true' || v === 1 || v === '1');
      save(); apply(); syncUI(); syncVisibility();
      try { toastFn(S.snapEnabled ? '已开启吸附到两侧' : '已关闭吸附 · 拖到哪停在哪'); } catch (e) {}
    },
    toggleSnap: function () { this.setSnap(!S.snapEnabled); },
    /* R86 · 外观：与开关一样共用 save()+apply()+syncUI()，打开/关掉完全对称 */
    setShape: function (v) { S.shape = (['none','heart','star'].indexOf(v) >= 0) ? v : 'none';
      save(); apply(); syncUI(); try { W.__ywSyncRangeNow && W.__ywSyncRangeNow(); } catch (e) {} },
    setOutlineW: function (v) { S.outlineW = Math.max(0, Math.min(8, parseFloat(v) || 0));
      var l = D.getElementById('fbOWV'); if (l) l.textContent = S.outlineW + ' px';
      var l2 = D.getElementById('ywFbSetOWV'); if (l2) l2.textContent = S.outlineW;
      save(); apply(); },
    setOutlineColor: function (v, fromInput) { S.outlineColor = String(v || '#1c1c1e');
      var e = D.getElementById('fbOC'); if (e && !fromInput) e.value = S.outlineColor;
      save(); apply(); syncUI(); },
    setInk: function (v, fromInput) { S.ink = String(v || '#3a3a3c');
      var e = D.getElementById('fbInk'); if (e && !fromInput) e.value = S.ink;
      save(); apply(); syncUI(); },
    toggleShadow: function () { S.shadowOn = !S.shadowOn; save(); apply(); syncUI(); },
    setShadowNum: function (id) {
      var e = D.getElementById(id); if (!e) return;
      var v = parseFloat(e.value) || 0;
      var map = { fbSX: 'shadowX', fbSY: 'shadowY', fbSB: 'shadowBlur', fbSA: 'shadowAlpha' };
      S[map[id]] = v;
      var l = D.getElementById(id + 'V'); if (l) l.textContent = v + (id === 'fbSA' ? ' %' : ' px');
      save(); apply();
    },
    setShadowColor: function (v, fromInput) { S.shadowColor = String(v || '#000000');
      var e = D.getElementById('fbShC'); if (e && !fromInput) e.value = S.shadowColor;
      save(); apply(); syncUI(); },
    setSide: function (v) {
      S.side = (v === 'left') ? 'left' : 'right';
      S.x = S.side === 'left' ? 8 : W.innerWidth - S.size - 8;
      save(); apply(); syncVisibility();
    },
    previewPanel: previewPanel,
    snap: function () { snap(); },
    resetPos: function () { S.x = null; S.y = null; S.side = 'right'; save(); position(); toastFn('位置已重置'); },
    reset: function () { var keep = S.enabled; S = load(); S = JSON.parse(JSON.stringify(DEF)); S.enabled = keep;
      save(); apply(); syncVisibility(); toastFn('已恢复默认'); },
    sync: function () { injectSettings(); injectBeautify(); apply(); syncUI(); },
    visible: function () { syncVisibility(); }
  };

  /* ---------- 启动 ---------- */
  function boot() {
    W.__YW108_FB_CLOSE = closePanel;   /* R108：供 head 最早捕获派发器复用 */
    build();
    injectSettings();
    injectBeautify();
    /* openApp / closeApp 只包一层，不新增观察器；切换 App 时同步显示状态 */
    /* R80 · 补上锁屏 / 密码页 / 解锁：点悬浮球「锁屏」格后球必须立刻让位 */
    ['openApp', 'closeApp', 'goHome', 'lockScreen', 'showPasscodeScreen', 'hidePasscodeScreen', 'openWifiModal', 'closeWifiModal'].forEach(function (name) {
      var fn = W[name];
      if (typeof fn !== 'function' || fn.__fbPatched) return;
      var wrapped = function () { var r = fn.apply(this, arguments); setTimeout(syncVisibility, 60); return r; };
      wrapped.__fbPatched = true;
      W[name] = wrapped;
    });
    /* 交互驱动兜底：捕获阶段 pointerdown 才同步一次，静止时零工作 */
    D.addEventListener('pointerdown', function () {
      /* R86 修 BUG：面板已经点开时不要重复同步，否则 0ms 后仍可能被自关 */
      setTimeout(function () {
        if (panel && panel.classList.contains('on')) return;
        syncVisibility();
      }, 0);
    }, true);
    D.addEventListener('keydown', function () { setTimeout(syncVisibility, 0); }, true);
    /* 设置 / 美化 App 打开时补注入（面板可能被重渲染） */
    var oa = W.openApp;
    if (typeof oa === 'function' && !oa.__fbUiPatched) {
      var w2 = function () {
        var r = oa.apply(this, arguments);
        var n = arguments[0];
        if (n === 'settings') setTimeout(injectSettings, 80);
        if (n === 'beautify') setTimeout(injectBeautify, 80);
        return r;
      };
      w2.__fbUiPatched = true; W.openApp = w2;
    }
    syncVisibility();
    patchGames();
    /* R79：异步快照可能晚于 boot 落地，700ms 后按镜像纠偏一次（只一次） */
    setTimeout(selfHeal, 700);
    setTimeout(patchGames, 1400);   /* R71 巡逻可能晚一拍重挂，再确认一次 */
  }

  /* =====================================================================
     R77 · 游戏「点得进去」最外层补丁
     index.html 的 R59/R71 巡逻在 Games.open 上还挂了一层
     「没接 API 直接 return」，导致用户点游戏卡在首页。这里包在最外层：
     无论里面拦不拦，都真正切到 gwView；没 API 只显示空状态，绝不本地落子。
     ===================================================================== */
  function patchGames() {
    var G = W.Games; if (!G || typeof G.open !== 'function' || G.open.__yw77) return;
    var orig = G.open;
    var wrapped = function (k) {
      try { orig.call(this, k); } catch (e) {}
      var h = D.getElementById('gwHome'), v = D.getElementById('gwView');
      if (h) h.style.display = 'none';
      if (v) v.style.display = 'flex';
      var n = D.getElementById('gwVName');
      if (n && k) n.textContent = ({ ttt: '井字棋', gob: '五子棋', mono: '大富翁 4Fun' })[k] || n.textContent;
      /* 判断内层是否真的开了局（有棋盘 / 有按钮） */
      var stage = D.getElementById('gwStage');
      var opened = !!(stage && (stage.querySelector('.gw-ttt,.gw-gob,.gw-mono,.gw-needapi') || stage.children.length));
      if (!opened && stage) {
        var api = false;
        try {
          var raw = localStorage.getItem('yuwan_aiConfig') || localStorage.getItem('aiConfig') || '';
          if (raw) { var c = JSON.parse(raw); api = !!((c.bu || c.baseUrl) && (c.ak || c.apiKey) && (c.md || c.model)); }
        } catch (e) {}
        if (!api) {
          stage.innerHTML = '<div class="gw-needapi"><div class="gw-needapi-ic">' +
            (W.__YW77_WIFI_SVG || '') + '</div><b>当前功能需要 API</b>' +
            '<span>小游戏由 AI 操作，本机不落子<br>连接后即可开局</span>' +
            '<button type="button" onclick="openApp(\'api\')">去连接 AI 能力</button></div>';
          var acts = D.getElementById('gwActions');
          if (acts) acts.innerHTML = '<button class="gw-btn" onclick="Games.home()">返回列表</button>';
          var say = D.getElementById('gwSayTx'); if (say) say.textContent = '';
          var st = D.getElementById('gwStat'); if (st) st.innerHTML = '';
        }
      }
      var body = D.getElementById('gwBody'); if (body) body.scrollTop = 0;
    };
    wrapped.__yw77 = true;
    G.open = wrapped;
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 600); });
  else setTimeout(boot, 600);
})();
