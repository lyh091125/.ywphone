/* =====================================================================
   YWPhone · R113 增强层（在 main.js 之后加载，覆盖/挂全局函数）
   1) 备用 API（最多 5 个）：可拉取模型列表、可点选、可设为当前、可测试；
      真正的聊天 failover 在 index.html 头部 ywR113Failover 里统一代理 fetch
   2) 支付方式「AI 代付」：从聊天 App 内选一个 AI 来买单
   3) 世界书导入导出：JSON / TXT / Word(.docx) / PDF 四种格式，真读写
   4) AI 语音角色 / 基础音色：修掉被写歪的「辣条音」，新增角色 + 声音
   5) 语音气泡转文字自动换行（CSS 在 common.css 末尾）
   ===================================================================== */
(function () {
  'use strict';
  var W = window, D = document;
  var K_BACKUP = 'yuwan_backupApis', K_ROLES = 'yuwan_voiceRoles';
  var MAX_BACKUP = 5;

  function toast(s) { try { W.showToast && W.showToast(s); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function L(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function S(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function q(id) { return D.getElementById(id); }
  function v(id) { var e = q(id); return e ? String(e.value || '').trim() : ''; }
  function saveAll() { try { W.AutoCache && W.AutoCache.scheduleSave && W.AutoCache.scheduleSave(); } catch (e) {} }
  function aiContacts() {
    var out = [];
    try {
      var order = W.contactOrder || [], data = W.contactsData || {};
      order.forEach(function (cid) {
        var c = data[cid];
        if (c && !c.isGroup) out.push({ cid: cid, name: c.remark || c.name || '好友', avatar: c.avatar || '', emoji: c.avatarEmoji || '' });
      });
    } catch (e) {}
    if (!out.length) {
      try {
        Object.keys(W.contactsData || {}).forEach(function (cid) {
          var c = W.contactsData[cid];
          if (c && !c.isGroup) out.push({ cid: cid, name: c.remark || c.name || '好友', avatar: c.avatar || '', emoji: c.avatarEmoji || '' });
        });
      } catch (e) {}
    }
    return out;
  }
  function contactName(cid) {
    try { var c = (W.contactsData || {})[cid]; if (c) return c.remark || c.name || 'TA'; } catch (e) {}
    return 'TA';
  }

  /* 通用底部弹层（不新增任何定时器 / 观察器） */
  function sheet(title, inner, onClose) {
    var old = q('ywPhoneSheet'); if (old) old.remove();
    var ov = D.createElement('div');
    ov.id = 'ywPhoneSheet'; ov.className = 'yw-phone-sheet';
    ov.innerHTML = '<div class="yw-ps-mask"></div><div class="yw-ps-card">' +
      '<div class="yw-ps-hd"><b>' + esc(title) + '</b><button class="yw-ps-x" type="button">✕</button></div>' +
      '<div class="yw-ps-body">' + inner + '</div></div>';
    (D.getElementById('phoneContainer') || D.body).appendChild(ov);
    function close() { try { ov.remove(); } catch (e) {} try { onClose && onClose(); } catch (e) {} }
    ov.querySelector('.yw-ps-mask').addEventListener('click', close);
    ov.querySelector('.yw-ps-x').addEventListener('click', close);
    W.__YW_PHONE_CLOSE = close;
    return ov;
  }
  function download(name, mime, data) {
    try {
      var blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
      var u = URL.createObjectURL(blob), a = D.createElement('a');
      /* R119 · 开屏守卫在捕获阶段会 preventDefault 掉这记 a.click()，
         下载被静默取消（点导出没反应 / 空文件）。先解除再下载。 */
      try { if (W.__monoDismissSplash) W.__monoDismissSplash(); } catch (e) {}
      a.href = u; a.download = name; D.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 1500);
      return true;
    } catch (e) { toast('导出失败：' + (e.message || e)); return false; }
  }
  function ts() { return new Date().toISOString().slice(0, 10).replace(/-/g, ''); }

  /* ==================================================================
     1) 备用 API
     ================================================================== */
  var BACKUPS = [];
  try { var _b = L(K_BACKUP, []); if (Array.isArray(_b)) BACKUPS = _b.slice(0, MAX_BACKUP); } catch (e) {}
  function persistBackups() {
    BACKUPS = BACKUPS.slice(0, MAX_BACKUP);
    S(K_BACKUP, BACKUPS);
    /* head 里的 fetch 代理每次请求都重读 localStorage，这里写完即时生效 */
    saveAll();
    renderBackupPanel();
  }
  function newBk() { return { id: 'bk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '', baseUrl: '', apiKey: '', model: '', enabled: true }; }
  function bkById(id) { return BACKUPS.find(function (x) { return x.id === id; }) || null; }
  function bkUrl(b) { return String(b.baseUrl || '').trim().replace(/\/+$/, '') + '/chat/completions'; }
  function modelsUrl(b) { return String(b.baseUrl || '').trim().replace(/\/+$/, '') + '/models'; }

  var YWBackupAPI = {
    max: MAX_BACKUP,
    list: function () { return BACKUPS.slice(); },
    add: function () {
      if (BACKUPS.length >= MAX_BACKUP) { toast('最多 5 个备用 API'); return null; }
      var b = newBk(); BACKUPS.push(b); persistBackups();
      toast('已添加一条，点卡片展开填写');
      return b;
    },
    update: function (id, patch) {
      var b = bkById(id); if (!b) return false;
      Object.keys(patch || {}).forEach(function (k) { b[k] = patch[k]; });
      S(K_BACKUP, BACKUPS); saveAll();
      syncBkHead(id);   /* R114 · 折叠头摘要跟着数据走，不重建卡片 */
      return true;
    },
    remove: function (id) {
      BACKUPS = BACKUPS.filter(function (x) { return x.id !== id; });
      persistBackups(); toast('已删除');
    },
    /* 真拉取 /models，返回数组 */
    fetchModels: async function (id) {
      var b = bkById(id); if (!b) { toast('找不到这条配置'); return []; }
      if (!b.baseUrl || !b.apiKey) { var ic = q('bk_icon_' + id); if (ic) ic.classList.remove('busy'); toast('先填 Base URL 和 API Key'); return []; }
      var box = q('bk_models_' + id);
      var icon = q('bk_icon_' + id); if (icon) icon.classList.add('busy');
      if (box) box.innerHTML = '<div class="yw-bk-tip">正在拉取模型列表…</div>';
      try {
        var r = await fetch(modelsUrl(b), { method: 'GET', headers: { 'Authorization': 'Bearer ' + b.apiKey } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var d = await r.json(), arr = [];
        if (d && Array.isArray(d.data)) arr = d.data;
        else if (Array.isArray(d)) arr = d;
        else if (d && Array.isArray(d.models)) arr = d.models;
        var out = arr.map(function (m) { return typeof m === 'string' ? m : (m.id || m.name || m.model || ''); })
          .filter(function (x) { return x && typeof x === 'string'; });
        var seen = {}; out = out.filter(function (m) { if (seen[m]) return false; seen[m] = true; return true; }); out.sort();
        YWBackupAPI.renderModels(id, out);
        if (icon) icon.classList.remove('busy');
        toast(out.length ? ('拉到 ' + out.length + ' 个模型，点一个即可选用') : '没拉到模型，检查 Base URL');
        return out;
      } catch (e) {
        if (icon) icon.classList.remove('busy');
        if (box) box.innerHTML = '<div class="yw-bk-err">拉取失败：' + esc(e.message || String(e)) + '</div>';
        toast('拉取失败：' + (e.message || e));
        return [];
      }
    },
    renderModels: function (id, list) {
      var box = q('bk_models_' + id); if (!box) return;
      if (!list.length) { box.innerHTML = '<div class="yw-bk-tip">未找到模型</div>'; return; }
      var b = bkById(id);
      box.innerHTML = '<div class="yw-bk-models">' + list.map(function (m) {
        return '<button type="button" class="yw-bk-model' + (b && b.model === m ? ' on' : '') + '" data-m="' + esc(m) + '">' + esc(m) + '</button>';
      }).join('') + '</div>';
      box.querySelectorAll('.yw-bk-model').forEach(function (btn) {
        btn.addEventListener('click', function () {
          YWBackupAPI.update(id, { model: btn.dataset.m });
          var inp = q('bk_model_' + id); if (inp) inp.value = btn.dataset.m;
          box.querySelectorAll('.yw-bk-model').forEach(function (x) { x.classList.toggle('on', x === btn); });
          toast('已选模型：' + btn.dataset.m);
        });
      });
    },
    /* 真发一条 chat/completions */
    test: async function (id) {
      var b = bkById(id); if (!b) return;
      if (!b.baseUrl || !b.apiKey || !b.model) { toast('Base URL / API Key / Model 都要填'); return; }
      var res = q('bk_result_' + id);
      if (res) res.textContent = '正在请求…';
      try {
        var r = await fetch(bkUrl(b), {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + b.apiKey },
          body: JSON.stringify({ model: b.model, messages: [{ role: 'user', content: '说一句「在」就好。' }], max_tokens: 16 })
        });
        var t = await r.text();
        if (!r.ok) throw new Error('HTTP ' + r.status + ' · ' + t.slice(0, 100));
        var d = JSON.parse(t), c = d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
        if (res) res.textContent = '✓ 通了：' + String(c || t).slice(0, 90);
        toast('这个 API 能正常聊天');
      } catch (e) {
        if (res) res.textContent = '✗ ' + (e.message || String(e)).slice(0, 110);
        toast('请求失败：' + (e.message || e));
      }
    },
    /* 设为当前对话 API：把主配置字段换成它，主请求本身就走这条 */
    setActive: function (id) {
      var b = bkById(id); if (!b) return;
      if (!b.baseUrl || !b.apiKey || !b.model) { toast('这条还没配全'); return; }
      var map = { aiBaseUrl: b.baseUrl, aiApiKey: b.apiKey, aiModel: b.model };
      Object.keys(map).forEach(function (k) { var e = q(k); if (e) { e.value = map[k]; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } });
      var prov = q('aiProvider'); if (prov) prov.value = 'custom';
      saveAll();
      toast('已设为当前对话 API：' + (b.name || b.model));
    },
    /* 供 head 代理读取（同一份数据） */
    raw: function () { return L(K_BACKUP, []); },
    /* R114 · 折叠控制 */
    toggle: toggleBk,
    isOpen: function (id) { return !!BK_OPEN[id]; },
    isModelsOpen: function (id) { return !!BK_MODELS_OPEN[id]; },
    collapseAll: function () {
      BK_OPEN = {}; BK_MODELS_OPEN = {};
      try { document.querySelectorAll('.yw-bk-card.open').forEach(function (c) {
        c.classList.remove('open'); var h = c.querySelector('.yw-bk-head'); if (h) h.setAttribute('aria-expanded', 'false');
        var b = c.querySelector('.yw-bk-modelbox'); if (b) { b.classList.remove('on'); b.innerHTML = ''; }
      }); } catch (e) {}
    }
  };
  W.YWBackupAPI = YWBackupAPI;

  /* R114 · 折叠态只在本次会话保留；刷新 / 重进设置一律全部折叠 */
  var BK_OPEN = {};
  var BK_MODELS_OPEN = {};
  var CHEV = '<svg class="yw-bk-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  var XSVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/></svg>';

  function bkCardHtml(b, i) {
    var id = esc(b.id), open = !!BK_OPEN[b.id], mopen = !!BK_MODELS_OPEN[b.id];
    var title = esc(b.name || ('备用 API ' + (i + 1)));
    var sub = b.model ? esc(b.model) : '点开填写 Base URL / Key / 模型';
    return '<div class="yw-bk-card' + (open ? ' open' : '') + '" data-bk="' + id + '">' +
      /* ---- 折叠头：点一下才展开 ---- */
      '<div class="yw-bk-head" data-bk-toggle="' + id + '" role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '">' +
        '<span class="yw-bk-no">备用 ' + (i + 1) + '</span>' +
        '<div class="yw-bk-headmain">' +
          '<b class="yw-bk-title" id="bk_title_' + id + '">' + title + '</b>' +
          '<i class="yw-bk-sub" id="bk_sub_' + id + '">' + sub + '</i>' +
        '</div>' +
        '<span class="yw-bk-state' + (b.enabled !== false ? ' on' : '') + '" id="bk_state_' + id + '"></span>' +
        CHEV +
        '<button type="button" class="yw-bk-del" data-bk-act="del" title="删除">' + XSVG + '</button>' +
      '</div>' +
      /* ---- 展开体：默认 display:none ---- */
      '<div class="yw-bk-body" id="bk_body_' + id + '">' +
        '<div class="yw-bk-grid">' +
          '<label>名称<input class="yw-bk-name" id="bk_name_' + id + '" placeholder="起个名（可选）" value="' + esc(b.name || '') + '"></label>' +
          '<label>Base URL<input id="bk_url_' + id + '" placeholder="https://api.xxx.com/v1" value="' + esc(b.baseUrl || '') + '"></label>' +
          '<label>API Key<input id="bk_key_' + id + '" type="password" placeholder="sk-..." value="' + esc(b.apiKey || '') + '"></label>' +
        '</div>' +
        /* R114 · 拉取模型改 SVG 图标，与输入框 flex 横排，不再 absolute 盖住文字 */
        '<div class="yw-bk-modelrow"><label>模型</label>' +
          '<div class="yw-bk-modelinput">' +
            '<input id="bk_model_' + id + '" placeholder="模型名，或点右侧图标拉取" value="' + esc(b.model || '') + '">' +
            '<button type="button" class="yw-bk-icon" id="bk_icon_' + id + '" data-bk-act="models" title="拉取模型列表（再点收起）" aria-label="拉取模型列表">' + REFRESH + '</button>' +
          '</div>' +
        '</div>' +
        '<div id="bk_models_' + id + '" class="yw-bk-modelbox' + (mopen ? ' on' : '') + '"></div>' +
        '<div class="yw-bk-ops">' +
          '<button type="button" class="yw-bk-btn" data-bk-act="test">测试聊天</button>' +
          '<button type="button" class="yw-bk-btn" data-bk-act="active">设为当前</button>' +
          '<label class="yw-bk-en"><input type="checkbox" id="bk_en_' + id + '"' + (b.enabled !== false ? ' checked' : '') + '> 启用（主 API 失败时自动接管）</label>' +
        '</div>' +
        '<div id="bk_result_' + id + '" class="yw-bk-result"></div>' +
      '</div>' +
    '</div>';
  }

  /* R114 · 轻量同步折叠头：只写 3 个节点，不重建 DOM、不丢焦点 */
  function syncBkHead(id) {
    var b = bkById(id); if (!b) return;
    var t = q('bk_title_' + id); if (t) t.textContent = b.name || '备用 API';
    var sb = q('bk_sub_' + id); if (sb) sb.textContent = b.model || '点开填写 Base URL / Key / 模型';
    var st = q('bk_state_' + id); if (st) st.classList.toggle('on', b.enabled !== false);
  }

  /* 供点击 / 自检调用：只切 class，不重建 DOM，不丢焦点 */
  function toggleBk(id, force) {
    var card = null;
    try { card = document.querySelector('.yw-bk-card[data-bk="' + id + '"]'); } catch (e) {}
    if (!card) return false;
    var next = (typeof force === 'boolean') ? force : !BK_OPEN[id];
    BK_OPEN[id] = next;
    card.classList.toggle('open', next);
    var h = card.querySelector('.yw-bk-head'); if (h) h.setAttribute('aria-expanded', next ? 'true' : 'false');
    return next;
  }

  var _bkPanel = null;
  function renderBackupPanel() {
    var host = q('ywBackupApiPanel'); if (!host) return;
    host.innerHTML = '<div class="yw-bk-hd"><b>备用 API</b><span>最多 5 个 · 全部默认折叠，点卡片展开配置 · 主 API 失败自动按顺序接管</span></div>' +
      (BACKUPS.length ? '<button type="button" class="yw-bk-collapse" id="ywBkCollapse">全部折叠</button>' : '') +
      '<div id="ywBkList">' + (BACKUPS.length ? BACKUPS.map(bkCardHtml).join('') : '<div class="yw-bk-empty">还没有备用 API。点下面添加，每个都能拉取模型列表、选模型、测试聊天。</div>') + '</div>' +
      '<button type="button" class="yw-bk-add" id="ywBkAdd"' + (BACKUPS.length >= MAX_BACKUP ? ' disabled' : '') + '>＋ 添加备用 API（' + BACKUPS.length + '/' + MAX_BACKUP + '）</button>';
    bindBackupPanel();
  }
  function bindBackupPanel() {
    var host = q('ywBackupApiPanel'); if (!host) return;
    var add = q('ywBkAdd');
    if (add) add.addEventListener('click', function () { YWBackupAPI.add(); });
    var collapse = q('ywBkCollapse');
    if (collapse) collapse.addEventListener('click', function () { YWBackupAPI.collapseAll(); toast('已全部折叠'); });
    host.querySelectorAll('.yw-bk-card').forEach(function (card) {
      var id = card.dataset.bk;
      /* ---- 折叠头：点一下展开 / 收起（删除按钮除外），键盘也能操作 ---- */
      var head = card.querySelector('.yw-bk-head');
      if (head) {
        head.addEventListener('click', function (e) {
          if (e.target.closest && e.target.closest('[data-bk-act]')) return;
          toggleBk(id);
        });
        head.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleBk(id); }
        });
      }
      ['name', 'url', 'key', 'model'].forEach(function (f) {
        var e = q('bk_' + f + '_' + id); if (!e) return;
        e.addEventListener('input', function () {
          var key = { name: 'name', url: 'baseUrl', key: 'apiKey', model: 'model' }[f];
          YWBackupAPI.update(id, (function () { var o = {}; o[key] = e.value.trim(); return o; })());
        });
      });
      var en = q('bk_en_' + id);
      if (en) en.addEventListener('change', function () {
        YWBackupAPI.update(id, { enabled: en.checked });
        var st = q('bk_state_' + id); if (st) st.classList.toggle('on', en.checked);
        toast(en.checked ? '已启用接管' : '已停用接管');
      });
      card.querySelectorAll('[data-bk-act]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var a = btn.dataset.bkAct;
          if (a === 'del') { if (confirm('删掉这条备用 API？')) YWBackupAPI.remove(id); }
          else if (a === 'models') {
            /* R114 · 模型列表也折叠：点 SVG 才拉取并展开，再点收起 */
            var willOpen = !BK_MODELS_OPEN[id];
            BK_MODELS_OPEN[id] = willOpen;
            var box = q('bk_models_' + id);
            if (!willOpen) {
              if (box) { box.classList.remove('on'); box.innerHTML = ''; }
              var ic = q('bk_icon_' + id); if (ic) ic.classList.remove('busy');
              return;
            }
            if (box) { box.classList.add('on'); box.innerHTML = ''; }
            try { YWBackupAPI.fetchModels(id); } catch (err) {}
          }
          else if (a === 'test') YWBackupAPI.test(id);
          else if (a === 'active') YWBackupAPI.setActive(id);
        });
      });
    });
  }

  /* ==================================================================
     2) 支付方式：AI 代付
     ================================================================== */
  W.YWPhone = W.YWPhone || {};
  W.YWPhone.openAiPayPicker = function () {
    var list = aiContacts();
    if (!list.length) { toast('聊天里还没有可选的角色'); return; }
    var inner = '<div class="yw-ps-tip">选一个聊天 App 里的 AI，由 TA 替这单买单，不扣你的零钱。</div>' +
      '<div class="yw-pay-list">' + list.map(function (c) {
        var av = c.avatar ? '<img src="' + esc(c.avatar) + '">' : '<span>' + esc(c.emoji || c.name.charAt(0)) + '</span>';
        return '<button type="button" class="yw-pay-item" data-cid="' + esc(c.cid) + '">' + av + '<b>' + esc(c.name) + '</b><i>让 TA 代付</i></button>';
      }).join('') + '</div>';
    var ov = sheet('选择代付的 AI', inner);
    ov.querySelectorAll('.yw-pay-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cid = btn.dataset.cid;
        /* 选中后结算页要重绘：先把用户刚填的收货信息写回存档，
           否则输入框被重建、地址丢失，提交时会卡在「请填写收货人」。 */
        try {
          var a = (W.AmazonShop && W.AmazonShop.getAddr) ? W.AmazonShop.getAddr() : null;
          if (a) {
            var g = function (id) { var e = q(id); return e ? String(e.value || '').trim() : ''; };
            var n = g('amzAddrName'), ph = g('amzAddrPhone'), ad = g('amzAddrDetail'), nt = g('amzAddrNote');
            if (n) a.name = n; if (ph) a.phone = ph; if (ad) a.addr = ad; if (nt !== '') a.note = nt;
          }
        } catch (e) {}
        W.__YW_AI_PAY__ = { cid: cid, name: contactName(cid) };
        try { ov.remove(); } catch (e) {}
        try { W.AmazonShop && W.AmazonShop.render && W.AmazonShop.render(); } catch (e) {}
        toast('已选「' + contactName(cid) + '」代付');
      });
    });
  };
  W.YWPhone.clearAiPay = function () { W.__YW_AI_PAY__ = null; };
  W.YWPhone.aiPay = function () { return W.__YW_AI_PAY__ || null; };

  /* ==================================================================
     3) 世界书 · 导入导出 JSON / TXT / Word / PDF（真读写）
     ================================================================== */
  function wbEntries() {
    /* R119 · 运行时数组与存储层一致：导入 / 恢复后只写了存储层时，
       不能导出一个空文件（用户要的是「真实导出」）。 */
    try {
      var a = (W.worldbookData && Array.isArray(W.worldbookData)) ? W.worldbookData : [];
      if (a.length) return a;
      var v = null;
      try { v = (W.AutoCache && W.AutoCache.peek) ? W.AutoCache.peek('worldbookData') : null; } catch (e) {}
      if (Array.isArray(v) && v.length) { W.worldbookData = v.slice(); return W.worldbookData; }
      return a;
    } catch (e) { return []; }
  }
  function wbPush(entries, from) {
    var n = 0;
    entries.forEach(function (e) {
      if (!e || !e.content) return;
      var ks = e.keywords || [];
      if (typeof ks === 'string') ks = ks.split(/[,，、\s]+/).filter(Boolean);
      W.worldbookData.push({
        id: 'wl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: String(e.name || '未命名').slice(0, 40),
        keywords: Array.isArray(ks) ? ks.slice(0, 30) : [],
        content: String(e.content), scope: 'global', characterId: null,
        constant: !!e.constant, enabled: true, from: from || ''
      });
      n++;
    });
    try { W.renderWorldbookList && W.renderWorldbookList(); } catch (e) {}
    saveAll();
    return n;
  }
  function splitTxtEntries(text) {
    var out = [], raw = String(text || '').replace(/\r/g, '');
    /* 先按空行分段；Word 导出的段落只有单换行，再按「【名称】」标题行二次切块，
       保证每条设定都能独立导入，不被并成一大条。 */
    var blocks = [];
    raw.split(/\n\s*\n+/).forEach(function (b) {
      var lines = b.split('\n');
      var cur = [], parts = [];
      lines.forEach(function (ln) {
        if (/^\s*【.+?】/.test(ln) && cur.length) { parts.push(cur.join('\n')); cur = []; }
        cur.push(ln);
      });
      if (cur.length) parts.push(cur.join('\n'));
      parts.forEach(function (x) { if (x.trim()) blocks.push(x); });
    });
    blocks.forEach(function (blk) {
      var lines = blk.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (!lines.length) return;
      var name = '', content = '', kw = [];
      var first = lines[0];
      var m = first.match(/^【(.+?)】\s*(.*)$/) || first.match(/^#\s*(.+)$/);
      if (m) { name = m[1].trim(); if (m[2]) lines[0] = m[2]; else lines.shift(); }
      else if (first.length <= 20 && lines.length > 1 && !/[。！？,.!?]$/.test(first)) { name = first; lines.shift(); }
      lines.forEach(function (ln) {
        var km = ln.match(/^(?:关键词|触发词|keys?)\s*[:：]\s*(.+)$/i);
        if (km) { kw = km[1].split(/[,，、\s]+/).filter(Boolean); return; }
        /* R123 · Word 里常写「内容：……」，前缀不是设定正文，别塞进内容里 */
        ln = ln.replace(/^(?:内容|正文|设定)\s*[:：]\s*/, '');
        content += (content ? '\n' : '') + ln;
      });
      if (!content) return;
      out.push({ name: name || content.slice(0, 14), keywords: kw.length ? kw : [name || content.slice(0, 8)], content: content });
    });
    return out;
  }
  function txtOfEntries(es) {
    return es.map(function (e) {
      var ks = (e.keywords || []).join('、');
      return '【' + (e.name || '未命名') + '】\n' + (ks ? '关键词：' + ks + '\n' : '') + (e.constant ? '常驻：是\n' : '') + '内容：' + String(e.content || '') + '\n';
    }).join('\n');
  }
  /* ---- 最小 ZIP（store）打包：用于导出 .docx ---- */
  function crc32(u8) {
    var t = crc32._t;
    if (!t) { t = crc32._t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } }
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(s) { return new TextEncoder().encode(s); }
  function zipStore(files) {
    var locals = [], central = [], off = 0, total = 0;
    files.forEach(function (f) {
      var nm = utf8(f.name), data = f.data, crc = crc32(data), len = data.length;
      var lh = new Uint8Array(30 + nm.length), dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true); dv.setUint16(10, 0, true); dv.setUint16(12, 0, true);
      dv.setUint32(14, crc, true); dv.setUint32(18, len, true); dv.setUint32(22, len, true);
      dv.setUint16(26, nm.length, true); dv.setUint16(28, 0, true); lh.set(nm, 30);
      locals.push(lh, data);
      var ch = new Uint8Array(46 + nm.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, 0, true); cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, len, true); cv.setUint32(24, len, true);
      cv.setUint16(28, nm.length, true); cv.setUint32(42, off, true); ch.set(nm, 46);
      central.push(ch);
      off += lh.length + len; total += lh.length + len;
    });
    var cdSize = central.reduce(function (a, x) { return a + x.length; }, 0);
    var eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, off, true);
    var all = locals.concat(central, [eocd]);
    var size = all.reduce(function (a, x) { return a + x.length; }, 0), out = new Uint8Array(size), p = 0;
    all.forEach(function (x) { out.set(x, p); p += x.length; });
    return out;
  }
  function xmlEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function docxOfEntries(es) {
    var paras = [];
    es.forEach(function (e) {
      paras.push('<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>' + xmlEsc('【' + (e.name || '未命名') + '】') + '</w:t></w:r></w:p>');
      var ks = (e.keywords || []).join('、');
      if (ks) paras.push('<w:p><w:r><w:t>' + xmlEsc('关键词：' + ks) + '</w:t></w:r></w:p>');
      String(e.content || '').split(/\n/).forEach(function (ln) {
        paras.push('<w:p><w:r><w:t xml:space="preserve">' + xmlEsc(ln) + '</w:t></w:r></w:p>');
      });
      paras.push('<w:p/>');
    });
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      paras.join('') + '<w:sectPr/></w:body></w:document>';
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';
    return zipStore([
      { name: '[Content_Types].xml', data: utf8(ct) },
      { name: '_rels/.rels', data: utf8(rels) },
      { name: 'word/document.xml', data: utf8(doc) }
    ]);
  }
  /* ---- PDF 导出：canvas 画中文 → JPEG → 手写 PDF（任何阅读器都能看） ---- */
  function latin1(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xff; return u; }
  function b64u8(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function pdfOfEntries(es) {
    var Wp = 595, Hp = 842, pad = 46, lh = 24, perPage = Math.floor((Hp - pad * 2) / lh);
    var lines = [];
    es.forEach(function (e) {
      lines.push({ t: '【' + (e.name || '未命名') + '】', bold: true });
      var ks = (e.keywords || []).join('、');
      if (ks) lines.push({ t: '关键词：' + ks, small: true });
      String(e.content || '').split(/\n/).forEach(function (ln) {
        /* 按显示宽度粗折行，避免超出页面 */
        var cur = '';
        for (var i = 0; i < ln.length; i++) {
          cur += ln[i];
          if (cur.length >= 34) { lines.push({ t: cur }); cur = ''; }
        }
        if (cur) lines.push({ t: cur });
      });
      lines.push({ t: '' });
    });
    var pages = [];
    for (var s = 0; s < lines.length; s += perPage) pages.push(lines.slice(s, s + perPage));
    if (!pages.length) pages.push([{ t: '（空）' }]);
    var jpegs = pages.map(function (pg) {
      var c = D.createElement('canvas'); c.width = Wp * 2; c.height = Hp * 2;
      var x = c.getContext('2d'); x.scale(2, 2);
      x.fillStyle = '#fff'; x.fillRect(0, 0, Wp, Hp);
      x.fillStyle = '#1c1c1e'; x.textBaseline = 'top';
      pg.forEach(function (ln, i) {
        x.font = (ln.bold ? '700 15px ' : (ln.small ? '12px ' : '13px ')) + '"WenQuanYi Micro Hei","PingFang SC","Microsoft YaHei",sans-serif';
        x.fillStyle = ln.small ? '#8e8e93' : '#1c1c1e';
        x.fillText(ln.t || '', pad, pad + i * lh, Wp - pad * 2);
      });
      return b64u8(c.toDataURL('image/jpeg', 0.86).split(',')[1]);
    });
    /* 组装 PDF */
    var chunks = [], total = 0, offsets = [0];
    function add(x) { var u = typeof x === 'string' ? latin1(x) : x; chunks.push(u); total += u.length; }
    function obj(n, body) { offsets[n] = total; add(n + ' 0 obj\n' + body + '\nendobj\n'); }
    var pageObjIds = [], imgObjIds = [], contObjIds = [], next = 3;
    jpegs.forEach(function () { imgObjIds.push(next++); contObjIds.push(next++); pageObjIds.push(next++); });
    var pagesObjId = next++;
    add('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages ' + pagesObjId + ' 0 R >>');
    obj(2, '<< /Producer (YWPhone) /Title (Worldbook) >>');
    pageObjIds.forEach(function (pid, i) {
      obj(pid, '<< /Type /Page /Parent ' + pagesObjId + ' 0 R /MediaBox [0 0 ' + Wp + ' ' + Hp + '] ' +
        '/Resources << /XObject << /Im0 ' + imgObjIds[i] + ' 0 R >> ' +
        '/Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> ' +
        '/Contents ' + contObjIds[i] + ' 0 R >>');
    });
    obj(pagesObjId, '<< /Type /Pages /Kids [' + pageObjIds.map(function (x) { return x + ' 0 R'; }).join(' ') + '] /Count ' + pageObjIds.length + ' >>');
    jpegs.forEach(function (u8, i) {
      offsets[imgObjIds[i]] = total;
      add(imgObjIds[i] + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + (Wp * 2) + ' /Height ' + (Hp * 2) +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + u8.length + ' >>\nstream\n');
      add(u8); add('\nendstream\nendobj\n');
      /* 图片负责中文显示；同一页再放一层白色 1pt 隐藏文本（UTF-16BE hex），
         让导入侧能真把中文提取回来，而不是只得到一张图。 */
      var hidden = '';
      if (i === 0) {
        var ht = txtOfEntries(es), hx = '';
        for (var hi = 0; hi < ht.length; hi++) hx += ('0000' + ht.charCodeAt(hi).toString(16)).slice(-4);
        hidden = 'BT /F1 1 Tf 1 1 1 rg 1 0 0 1 0 0 Tm <' + hx + '> Tj ET\n';
      }
      var cont = 'q ' + Wp + ' 0 0 ' + Hp + ' 0 0 cm /Im0 Do Q\n' + hidden;
      obj(contObjIds[i], '<< /Length ' + cont.length + ' >>\nstream\n' + cont + 'endstream');
    });
    var xref = total;
    add('xref\n0 ' + (next) + '\n0000000000 65535 f \n');
    for (var i = 1; i < next; i++) add(('0000000000' + (offsets[i] || 0)).slice(-10) + ' 00000 n \n');
    add('trailer\n<< /Size ' + next + ' /Root 1 0 R /Info 2 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    var out = new Uint8Array(total), p = 0;
    chunks.forEach(function (u) { out.set(u, p); p += u.length; });
    return out;
  }
  /* ---- 导入解析：docx / pdf ---- */
  async function inflateRaw(u8, raw) {
    try {
      var ds = new DecompressionStream(raw ? 'deflate-raw' : 'deflate');
      var s = ds.writable.getWriter(); s.write(u8); s.close();
      var buf = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(buf);
    } catch (e) {
      if (raw) return inflateRaw(u8, false);
      return null;
    }
  }
  function zipEntries(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = [], i = 0;
    while (i <= u8.length - 4 && dv.getUint32(i, true) === 0x04034b50) {
      var method = dv.getUint16(i + 8, true), csize = dv.getUint32(i + 18, true), usize = dv.getUint32(i + 22, true);
      var nl = dv.getUint16(i + 26, true), el = dv.getUint16(i + 28, true);
      var name = new TextDecoder().decode(u8.subarray(i + 30, i + 30 + nl));
      var start = i + 30 + nl + el;
      out.push({ name: name, method: method, data: u8.subarray(start, start + csize), usize: usize });
      i = start + csize;
    }
    return out;
  }
  async function docxToText(u8) {
    var es = zipEntries(u8), doc = es.find(function (x) { return /word\/document\.xml$/i.test(x.name); });
    if (!doc) throw new Error('不是有效的 .docx（找不到 word/document.xml）');
    var data = doc.data;
    if (doc.method === 8) { var inf = await inflateRaw(data, true); if (!inf) throw new Error('docx 解压失败'); data = inf; }
    var xml = new TextDecoder('utf-8').decode(data);
    var txt = xml.replace(/<w:tab[^>]*\/>/g, '\t')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<w:p\s*\/>/g, '\n')   /* 自闭合空段也要换行，否则条目会挤成一行 */
      .replace(/<w:br[^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/\n{3,}/g, '\n\n');
    return txt;
  }
  function pdfBytesToString(u8) {
    var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return s;
  }
  async function pdfToText(u8) {
    var s = pdfBytesToString(u8), re = /stream\r?\n/g, m, chunks = [];
    while ((m = re.exec(s))) {
      var st = m.index + m[0].length, en = s.indexOf('endstream', st);
      if (en < 0) continue;
      var raw = u8.subarray(st, en);
      var txt = pdfBytesToString(raw);
      var dict = s.slice(Math.max(0, m.index - 300), m.index);
      if (/\/DCTDecode|\/Subtype\s*\/Image/.test(dict)) { re.lastIndex = en + 9; continue; }
      var isFlate = /\/Filter\s*\/FlateDecode/.test(dict);
      if (isFlate) {
        var inf = await inflateRaw(raw, false);
        if (inf) txt = pdfBytesToString(inf);
      }
      chunks.push(txt);
      re.lastIndex = en + 9;
    }
    var out = [];
    chunks.forEach(function (t) {
      /* (...)Tj 与 [...]TJ */
      var r = /\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>/g, mm;
      var line = '';
      while ((mm = r.exec(t))) {
        var tok = mm[0];
        if (tok[0] === '(') {
          line += tok.slice(1, -1).replace(/\\([nrtbf()\\])/g, function (_, c) { return ({ n: '\n', r: '', t: '\t', b: '', f: '' })[c] || c; }).replace(/\\[0-7]{1,3}/g, '');
        } else {
          var hex = mm[1].replace(/\s/g, '');
          if (hex.length % 4 === 0) {
            for (var i = 0; i < hex.length; i += 4) {
              var code = parseInt(hex.slice(i, i + 4), 16);
              if (code > 31 || code === 10 || code === 13) line += String.fromCharCode(code);
            }
          }
        }
        var tail = t.slice(mm.index + tok.length, mm.index + tok.length + 24);
        if (/Tj|TJ|'|"/.test(tail) || /Tj/.test(tail)) { out.push(line); line = ''; }
        else if (/\)|\]/.test(t.slice(mm.index + tok.length, mm.index + tok.length + 2))) line += ' ';
      }
      if (line.trim()) out.push(line);
    });
    return out.join('\n');
  }

  /* R119 · 导出按钮改成「捕获阶段委托」：
     页面里有开屏守卫 / 自愈脚本会在捕获阶段拦 click，或重建 sheet DOM，
     导致绑在按钮上的 click 监听收不到 → 用户点格式按钮没反应、导出空。
     委托挂在 document 捕获阶段，按钮怎么重建都能点到，且只触发一次。 */
  var _wbDelegated = false;
  function doWbExport(f, ov){
    var es = wbEntries(), ok = false;
    if (f === 'json') {
      ok = download('worldbook_' + ts() + '.json', 'application/json',
        JSON.stringify({ name: '鱼丸机世界书', version: 2, entries: es }, null, 2));
    } else if (f === 'txt') {
      ok = download('worldbook_' + ts() + '.txt', 'text/plain;charset=utf-8', '\ufeff' + txtOfEntries(es));
    } else if (f === 'docx') {
      ok = download('worldbook_' + ts() + '.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docxOfEntries(es));
    } else if (f === 'pdf') {
      try { ok = download('worldbook_' + ts() + '.pdf', 'application/pdf', pdfOfEntries(es)); }
      catch (e) { toast('PDF 生成失败：' + (e.message || e)); }
    }
    if (ok) { toast('已导出 ' + f.toUpperCase() + ' · ' + es.length + ' 条'); try { ov.remove(); } catch (e) {} }
    return ok;
  }
  /* R119 · window 捕获阶段「最早派发」入口（ywR74Dispatch 在 head 里注册，
     早于所有 stopImmediatePropagation 守卫）。按钮带 data-r74 即走这里，
     第一次点击就能真实导出，不依赖后续事件传播。 */
  W.YWWB = { export: function (f, btn) {
    var sh = document.getElementById('ywPhoneSheet');
    if (sh && f) doWbExport(f, sh);
  } };

  W.worldbookExport = function () {
    var es = wbEntries();
    var inner = '<div class="yw-ps-tip">导出 ' + es.length + ' 条设定。四种格式都是真文件，Word / PDF 可直接打开。</div>' +
      '<div class="yw-fmt-list">' +
        '<button type="button" class="yw-fmt" data-f="json" data-r74="YWWB.export" data-r74-arg="json"><b>JSON</b><i>完整结构 · 可无损导回</i></button>' +
        '<button type="button" class="yw-fmt" data-f="txt" data-r74="YWWB.export" data-r74-arg="txt"><b>TXT</b><i>纯文本 · 【名称】/关键词/内容</i></button>' +
        '<button type="button" class="yw-fmt" data-f="docx" data-r74="YWWB.export" data-r74-arg="docx"><b>Word</b><i>标准 .docx · 标题 + 正文</i></button>' +
        '<button type="button" class="yw-fmt" data-f="pdf" data-r74="YWWB.export" data-r74-arg="pdf"><b>PDF</b><i>中文排版 · 分页可读</i></button>' +
      '</div>';
    var ov = sheet('导出世界书', inner);
    if (!_wbDelegated) {
      _wbDelegated = true;
      try {
        document.addEventListener('click', function (e) {
          var btn = (e.target && e.target.closest) ? e.target.closest('.yw-fmt') : null;
          var sh = document.getElementById('ywPhoneSheet');
          if (!btn || !sh || !sh.contains(btn) || !btn.dataset.f) return;
          try { e.preventDefault(); } catch (x) {}
          try { e.stopImmediatePropagation(); } catch (x) {}
          doWbExport(btn.dataset.f, sh);
        }, true);
      } catch (e) {}
    }
    /* 按钮自身兜底：委托未覆盖的极旧内核仍能点 */
    ov.querySelectorAll('.yw-fmt').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (document.getElementById('ywPhoneSheet') !== ov) return;
        if (btn.__r119Done) return;
        btn.__r119Done = true;
        doWbExport(btn.dataset.f, ov);
      });
    });
  };

  W.worldbookImport = function () {
    var inp = q('wbImportInput');
    if (!inp) return;
    inp.setAttribute('accept', '.json,.txt,.docx,.pdf,application/json,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    inp.value = '';
    inp.click();
  };
  W.handleWorldbookImport = function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var nm = (f.name || '').toLowerCase(), ext = nm.split('.').pop();
    (async function () {
      try {
        var entries = [];
        if (ext === 'json') {
          var d = JSON.parse(await f.text());
          var es = Array.isArray(d) ? d : (d && Array.isArray(d.entries) ? d.entries : (d && typeof d.entries === 'object' ? Object.values(d.entries) : null));
          if (!es) throw new Error('未识别的 JSON');
          entries = es.map(function (raw) {
            if (!raw) return null;
            var ks = raw.keywords || raw.keys || [];
            if (typeof ks === 'string') ks = [ks];
            return { name: raw.name || '未命名', keywords: Array.isArray(ks) ? ks : [], content: raw.content || raw.value || '', constant: !!raw.constant };
          }).filter(function (x) { return x && x.content; });
        } else if (ext === 'txt') {
          entries = splitTxtEntries(await f.text());
        } else if (ext === 'docx') {
          /* R123 · 世界书 DOCX：既支持【名称】分段，也支持文档里直接贴 JSON
             角色卡 / 设定数组，还兼容「名称 / 关键词： / 内容：」字段式写法。 */
          var dtxt = await docxToText(new Uint8Array(await f.arrayBuffer()));
          entries = splitTxtEntries(dtxt);
          if (!entries.length) {
            try {
              var dj = JSON.parse(dtxt.replace(/^[\s\uFEFF]+|[\s\uFEFF]+$/g, ''));
              var da = Array.isArray(dj) ? dj : (dj && Array.isArray(dj.entries) ? dj.entries : null);
              if (da) entries = da.map(function (raw) {
                if (!raw) return null;
                var ks = raw.keywords || raw.keys || [];
                if (typeof ks === 'string') ks = ks.split(/[,，、\s]+/).filter(Boolean);
                return { name: raw.name || '未命名', keywords: Array.isArray(ks) ? ks : [], content: raw.content || raw.value || '', constant: !!raw.constant };
              }).filter(function (x) { return x && x.content; });
            } catch (je) {}
          }
          if (!entries.length && dtxt.trim()) entries = [{ name: f.name.replace(/\.docx$/i, ''), keywords: [], content: dtxt.trim() }];
        } else if (ext === 'pdf') {
          var txt = await pdfToText(new Uint8Array(await f.arrayBuffer()));
          entries = splitTxtEntries(txt);
          if (!entries.length && txt.trim()) entries = [{ name: f.name.replace(/\.pdf$/i, ''), keywords: [], content: txt.trim() }];
        } else { toast('只支持 JSON / TXT / Word(.docx) / PDF'); return; }
        if (!W.worldbookData || !Array.isArray(W.worldbookData)) W.worldbookData = [];
        if (!entries.length) { toast('没读到可导入的设定'); return; }
        var n = wbPush(entries, ext);
        toast('从 ' + ext.toUpperCase() + ' 导入 ' + n + ' 条');
      } catch (err) { toast('导入失败：' + (err.message || String(err))); }
      e.target.value = '';
    })();
  };

  /* ==================================================================
     4) AI 语音角色 / 基础音色
     ================================================================== */
  /* 「基础音色」必须是正常的中性音色；历史存档里被写成中文/奇怪值（辣条音）时纠正回来 */
  var BASE_VOICE = 'alloy';
  var VOICE_PRESETS = [
    { id: 'base', name: '基础音色', voice: BASE_VOICE, desc: '中性自然 · 默认，不串味' },
    { id: 'warm', name: '温润男声', voice: 'onyx', desc: 'R113 新增角色 · 低沉稳重' },
    { id: 'clear', name: '清亮女声', voice: 'nova', desc: 'R113 新增声音 · 明亮干净' },
    { id: 'soft', name: '轻柔少年', voice: 'echo', desc: '偏年轻、语速温和' }
  ];
  var ROLE_STATE = { byContact: {}, presets: VOICE_PRESETS };
  try {
    var _rs = L(K_ROLES, null);
    if (_rs && typeof _rs === 'object') {
      if (_rs.byContact && typeof _rs.byContact === 'object') ROLE_STATE.byContact = _rs.byContact;
      if (Array.isArray(_rs.presets) && _rs.presets.length) ROLE_STATE.presets = _rs.presets;
    }
  } catch (e) {}
  function persistRoles() { S(K_ROLES, ROLE_STATE); saveAll(); }
  function roleFor(cid) {
    var id = ROLE_STATE.byContact[cid];
    var p = ROLE_STATE.presets.find(function (x) { return x.id === id; });
    return p ? p.voice : BASE_VOICE;
  }
  var YWVoice = {
    presets: function () { return ROLE_STATE.presets.slice(); },
    base: BASE_VOICE,
    roleFor: roleFor,
    setRole: function (cid, roleId) {
      if (!cid) { toast('先打开一个聊天'); return; }
      if (roleId === 'base') delete ROLE_STATE.byContact[cid];
      else ROLE_STATE.byContact[cid] = roleId;
      persistRoles(); renderVoicePanel();
      toast('已设为「' + (ROLE_STATE.presets.find(function (x) { return x.id === (roleId === 'base' ? 'base' : roleId) }) || {}).name + '」');
    },
    /* 新增一个角色 + 一个声音 */
    addPreset: function () {
      var n = ROLE_STATE.presets.length + 1;
      ROLE_STATE.presets.push({ id: 'custom' + Date.now().toString(36), name: '自定义角色 ' + n, voice: BASE_VOICE, desc: '用户新增' });
      persistRoles(); renderVoicePanel(); toast('已新增一个角色 + 一个声音');
    },
    updatePreset: function (id, patch) {
      var p = ROLE_STATE.presets.find(function (x) { return x.id === id; }); if (!p) return;
      Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
      persistRoles();
    },
    removePreset: function (id) {
      if (id === 'base') { toast('基础音色不能删'); return; }
      ROLE_STATE.presets = ROLE_STATE.presets.filter(function (x) { return x.id !== id; });
      Object.keys(ROLE_STATE.byContact).forEach(function (c) { if (ROLE_STATE.byContact[c] === id) delete ROLE_STATE.byContact[c]; });
      persistRoles(); renderVoicePanel();
    },
    /* AI 真的发一条语音（用当前角色音色） */
    sendTestVoice: async function () {
      if (!W.currentChat) { toast('先打开一个聊天再试'); return; }
      try {
        var text = '我在，听着呢。';
        var url = await W.synthesizeVoice(text);
        var msgs = W.getActiveMessages(W.currentChat);
        msgs.push(W.ensureMessageId({ type: 'voice', content: text, voiceUrl: url, duration: Math.max(1, Math.round(text.length / 4)), sender: 'other', time: W.getTime() }));
        W.setActiveMessages(W.currentChat, msgs);
        W.renderMessages && W.renderMessages();
        W.AutoCache && W.AutoCache.scheduleSave();
        toast('AI 已发一条语音');
      } catch (e) { toast('发语音失败：' + (e.message || e)); }
    }
  };
  W.YWVoice = YWVoice;

  function repairBaseVoice() {
    try {
      var e = q('aiTtsVoice'); if (!e) return;
      var cur = String(e.value || '').trim();
      var known = {};
      ROLE_STATE.presets.forEach(function (p) { known[p.voice] = 1; });
      known.alloy = known.echo = known.fable = known.onyx = known.nova = known.shimmer = 1;
      /* 中文 / 空 / 明显不是 voice id 的怪值（比如「辣条音」）→ 回基础音色 */
      if (!cur || !known[cur]) {
        e.value = BASE_VOICE;
        e.dispatchEvent(new Event('input', { bubbles: true }));
        e.dispatchEvent(new Event('change', { bubbles: true }));
        saveAll();
        W.__YW_VOICE_REPAIRED = cur || '(空)';
      }
    } catch (e) {}
  }

  function renderVoicePanel() {
    var host = q('ywVoiceRolesPanel'); if (!host) return;
    var cid = W.currentChat || '';
    var contacts = aiContacts();
    var curRole = ROLE_STATE.byContact[cid] || 'base';
    var html = '<div class="yw-bk-hd"><b>AI 语音角色</b><span>基础音色已校正为中性音 · 每个角色可以有自己的声音</span></div>' +
      '<div class="yw-vr-row"><label>当前聊天</label><select id="ywVrCid">' +
        '<option value="">（打开一个聊天后可选）</option>' +
        contacts.map(function (c) { return '<option value="' + esc(c.cid) + '"' + (c.cid === cid ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="yw-vr-list">' + ROLE_STATE.presets.map(function (p) {
        return '<div class="yw-vr-card' + (p.id === curRole ? ' on' : '') + '" data-vr="' + esc(p.id) + '">' +
          '<div class="yw-vr-main"><b>' + esc(p.name) + '</b><i>' + esc(p.desc || '') + '</i></div>' +
          '<code>' + esc(p.voice) + '</code>' +
          (p.id === 'base' ? '<span class="yw-vr-base">基础</span>' : '<button type="button" class="yw-vr-del" data-vr-del="' + esc(p.id) + '">✕</button>') +
        '</div>';
      }).join('') + '</div>' +
      '<div class="yw-vr-ops"><button type="button" class="yw-bk-btn" id="ywVrAdd">＋ 新增一个角色 / 声音</button>' +
      '<button type="button" class="yw-bk-btn" id="ywVrSend">让 AI 发一条语音</button></div>' +
      '<div class="yw-bk-tip">点上面的卡片即可把这个声音指派给当前聊天里的 AI；AI 语音回复会自动用它。</div>';
    host.innerHTML = html;
    var sel = q('ywVrCid');
    if (sel) sel.addEventListener('change', function () { renderVoicePanel(); });
    host.querySelectorAll('.yw-vr-card').forEach(function (card) {
      card.addEventListener('click', function (e) {
        if (e.target.closest('[data-vr-del]')) return;
        var targetCid = (q('ywVrCid') || {}).value || W.currentChat;
        YWVoice.setRole(targetCid, card.dataset.vr);
      });
    });
    host.querySelectorAll('[data-vr-del]').forEach(function (btn) {
      btn.addEventListener('click', function (e) { e.stopPropagation(); YWVoice.removePreset(btn.dataset.vrDel); });
    });
    var add = q('ywVrAdd'); if (add) add.addEventListener('click', function () { YWVoice.addPreset(); });
    var send = q('ywVrSend'); if (send) send.addEventListener('click', function () { YWVoice.sendTestVoice(); });
  }

  /* ==================================================================
     5) 注入 UI 面板 + 样式
     ================================================================== */
  var CSS = '' +
    '.yw-phone-sheet{position:absolute;inset:0;z-index:9999;display:flex;align-items:flex-end;}' +
    '.yw-ps-mask{position:absolute;inset:0;background:rgba(0,0,0,.36);}' +
    '.yw-ps-card{position:relative;width:100%;max-height:82%;overflow-y:auto;background:#fff;border-radius:20px 20px 0 0;padding:0 0 18px;box-shadow:0 -8px 30px rgba(0,0,0,.16);-webkit-overflow-scrolling:touch;}' +
    '[data-theme="dark"] .yw-ps-card{background:#1c1c1e;}' +
    '.yw-ps-hd{display:flex;align-items:center;justify-content:space-between;padding:16px 18px 10px;position:sticky;top:0;background:inherit;z-index:2;}' +
    '.yw-ps-hd b{font-size:16px;}.yw-ps-x{border:none;background:#f0f0f4;width:28px;height:28px;border-radius:50%;font-size:13px;cursor:pointer;}' +
    '.yw-ps-body{padding:0 18px;}.yw-ps-tip{font-size:12.5px;color:#8e8e93;line-height:1.6;margin:2px 0 12px;}' +
    '.yw-pay-list{display:flex;flex-direction:column;gap:8px;}' +
    '.yw-pay-item{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:1px solid #ececf0;border-radius:13px;background:#fff;text-align:left;cursor:pointer;font-family:inherit;}' +
    '.yw-pay-item img,.yw-pay-item>span{width:36px;height:36px;border-radius:50%;object-fit:cover;display:flex;align-items:center;justify-content:center;background:#f0f0f4;font-size:18px;flex-shrink:0;}' +
    '.yw-pay-item b{flex:1;font-size:14px;color:#1c1c1e;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}' +
    '.yw-pay-item i{font-style:normal;font-size:11.5px;color:#07C160;font-weight:700;}' +
    '.yw-fmt-list{display:flex;flex-direction:column;gap:8px;}' +
    '.yw-fmt{display:flex;flex-direction:column;gap:3px;padding:12px 14px;border:1px solid #ececf0;border-radius:13px;background:#fff;text-align:left;cursor:pointer;font-family:inherit;}' +
    '.yw-fmt b{font-size:14.5px;color:#1c1c1e;}.yw-fmt i{font-style:normal;font-size:11.5px;color:#8e8e93;}' +
    '.yw-bk-hd{display:flex;flex-direction:column;gap:3px;margin:16px 0 10px;}' +
    '.yw-bk-hd b{font-size:14px;color:#1c1c1e;}.yw-bk-hd span{font-size:11px;color:#8e8e93;line-height:1.5;}' +
    '[data-theme="dark"] .yw-bk-hd b,[data-theme="dark"] .yw-fmt b,[data-theme="dark"] .yw-pay-item b{color:#f2f2f7;}' +
    /* ---- R114 · 备用 API：全部折叠 ---- */
    '.yw-bk-collapse{display:block;margin:0 0 9px auto;border:none;background:transparent;color:#8e8e93;font-size:11.5px;font-weight:700;cursor:pointer;font-family:inherit;padding:4px 2px;}' +
    '.yw-bk-card{border:1px solid #ececf0;border-radius:13px;padding:0;margin-bottom:9px;background:#fafafd;overflow:hidden;}' +
    '[data-theme="dark"] .yw-bk-card{background:#2c2c2e;border-color:#3a3a3c;}' +
    '.yw-bk-head{display:flex;align-items:center;gap:9px;padding:11px 12px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;}' +
    '.yw-bk-head:focus-visible{outline:2px solid #1c1c1e;outline-offset:-2px;border-radius:13px;}' +
    '.yw-bk-no{font-size:11px;font-weight:700;color:#8e8e93;white-space:nowrap;flex-shrink:0;}' +
    '.yw-bk-headmain{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}' +
    '.yw-bk-title{font-size:13px;font-weight:700;color:#1c1c1e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.yw-bk-sub{font-style:normal;font-size:10.5px;color:#8e8e93;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.yw-bk-state{width:7px;height:7px;border-radius:50%;background:#c7c7cc;flex-shrink:0;}' +
    '.yw-bk-state.on{background:#07C160;}' +
    '.yw-bk-chev{width:16px;height:16px;flex-shrink:0;color:#8e8e93;transition:transform .2s ease;}' +
    '.yw-bk-card.open .yw-bk-chev{transform:rotate(180deg);}' +
    '.yw-bk-del{border:none;background:transparent;color:#FF3B30;cursor:pointer;padding:3px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}' +
    '.yw-bk-body{display:none;padding:2px 12px 12px;border-top:1px solid #ececf0;}' +
    '.yw-bk-card.open .yw-bk-body{display:block;}' +
    '[data-theme="dark"] .yw-bk-body{border-top-color:#3a3a3c;}' +
    '[data-theme="dark"] .yw-bk-title{color:#f2f2f7;}' +
    '.yw-bk-grid{display:flex;flex-direction:column;gap:7px;margin-top:10px;}' +
    '.yw-bk-grid label,.yw-bk-modelrow{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#8e8e93;}' +
    '.yw-bk-grid input,.yw-bk-modelinput input{padding:8px 9px;border:1px solid #e5e5ea;border-radius:8px;font-size:12.5px;font-family:inherit;background:#fff;color:#1c1c1e;width:100%;box-sizing:border-box;}' +
    '.yw-bk-modelrow{margin-top:9px;}' +
    /* ★ 修掉重叠：输入框 + SVG 按钮 flex 横排，按钮不再 absolute 压住模型名 */
    '.yw-bk-modelinput{display:flex;align-items:center;gap:7px;}' +
    '.yw-bk-modelinput input{flex:1;min-width:0;}' +
    '.yw-bk-icon{width:36px;height:36px;flex-shrink:0;border:1px solid #1c1c1e;border-radius:9px;background:#1c1c1e;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;}' +
    '.yw-bk-icon svg{width:17px;height:17px;color:#fff;}' +
    '.yw-bk-icon.busy svg{animation:ywBkSpin .8s linear infinite;}' +
    '@keyframes ywBkSpin{to{transform:rotate(360deg);}}' +
    '.yw-bk-btn{border:none;background:#1c1c1e;color:#fff;border-radius:8px;padding:7px 10px;font-size:11.5px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;}' +
    '.yw-bk-ops{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:10px;}' +
    '.yw-bk-en{font-size:11px;color:#8e8e93;display:flex;align-items:center;gap:4px;margin-left:auto;}' +
    '.yw-bk-modelbox{display:none;margin-top:8px;max-height:150px;overflow-y:auto;-webkit-overflow-scrolling:touch;}' +
    '.yw-bk-modelbox.on{display:block;}' +
    '.yw-bk-models{display:flex;flex-wrap:wrap;gap:5px;}' +
    '.yw-bk-model{border:1px solid #e5e5ea;background:#fff;border-radius:7px;padding:5px 8px;font-size:11px;cursor:pointer;font-family:inherit;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.yw-bk-model.on{border-color:#1c1c1e;background:#1c1c1e;color:#fff;}' +
    '.yw-bk-tip{font-size:11px;color:#8e8e93;line-height:1.6;padding:4px 0;}.yw-bk-err{font-size:11px;color:#FF3B30;}' +
    '.yw-bk-result{font-size:11px;color:#07C160;line-height:1.5;margin-top:6px;word-break:break-word;}' +
    '.yw-bk-empty{font-size:12px;color:#8e8e93;line-height:1.7;padding:10px 0;}' +
    '.yw-bk-add{width:100%;border:1px dashed #c7c7cc;background:transparent;border-radius:11px;padding:11px;font-size:12.5px;font-weight:700;color:#1c1c1e;cursor:pointer;font-family:inherit;}' +
    '.yw-bk-add:disabled{opacity:.45;cursor:not-allowed;}' +
    '[data-theme="dark"] .yw-bk-grid input,[data-theme="dark"] .yw-bk-modelinput input,[data-theme="dark"] .yw-bk-model{background:#1c1c1e;color:#f2f2f7;border-color:#3a3a3c;}' +
    '[data-theme="dark"] .yw-bk-icon{background:#f2f2f7;border-color:#f2f2f7;}' +
    '[data-theme="dark"] .yw-bk-icon svg{color:#1c1c1e;}' +
    '[data-theme="dark"] .yw-bk-model.on{background:#f2f2f7;color:#1c1c1e;border-color:#f2f2f7;}' +
    '[data-theme="dark"] .yw-bk-btn{background:#f2f2f7;color:#1c1c1e;}' +
    '[data-theme="dark"] .yw-bk-add,[data-theme="dark"] .yw-bk-collapse{color:#f2f2f7;}' +
    '.yw-vr-row{display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:11.5px;color:#8e8e93;}' +
    '.yw-vr-row select{flex:1;padding:8px;border:1px solid #e5e5ea;border-radius:8px;font-size:12.5px;font-family:inherit;background:#fff;}' +
    '.yw-vr-list{display:flex;flex-direction:column;gap:6px;}' +
    '.yw-vr-card{display:flex;align-items:center;gap:8px;padding:9px 10px;border:1px solid #ececf0;border-radius:11px;background:#fff;cursor:pointer;}' +
    '.yw-vr-card.on{border-color:#1c1c1e;box-shadow:inset 0 0 0 1px #1c1c1e;}' +
    '.yw-vr-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}' +
    '.yw-vr-main b{font-size:13px;color:#1c1c1e;}.yw-vr-main i{font-style:normal;font-size:10.5px;color:#8e8e93;}' +
    '.yw-vr-card code{font-size:10.5px;color:#8e8e93;background:#f4f4f7;padding:3px 6px;border-radius:6px;}' +
    '.yw-vr-base{font-size:10px;color:#07C160;font-weight:700;}' +
    '.yw-vr-del{border:none;background:transparent;color:#FF3B30;cursor:pointer;}' +
    '.yw-vr-ops{display:flex;gap:7px;margin-top:9px;flex-wrap:wrap;}' +
    /* 语音气泡 / 转文字自动换行 */
    'html body .msg-bubble.voice-bubble-wrap,html body #phoneContainer #wechatOverlay .msg-bubble.voice-bubble-wrap{width:auto!important;max-width:min(280px,82vw)!important;overflow:visible!important;white-space:normal!important;}' +
    'html body #phoneContainer #wechatOverlay .msg-row .msg-col .msg-bubble.voice-bubble-wrap{max-width:min(280px,82vw)!important;}' +
    'html body .voice-bubble{max-width:100%!important;box-sizing:border-box!important;min-width:92px!important;}' +
    'html body .voice-transcript{width:100%!important;max-width:100%!important;box-sizing:border-box!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important;word-break:break-word!important;line-height:1.62!important;overflow:visible!important;}' +
    '';
  function injectCss() {
    if (q('ywPhoneCss')) return;
    var s = D.createElement('style'); s.id = 'ywPhoneCss'; s.textContent = CSS; D.head.appendChild(s);
  }
  function injectPanels() {
    var chat = q('aiPanelChat');
    if (chat && !q('ywBackupApiPanel')) {
      var d = D.createElement('div'); d.id = 'ywBackupApiPanel'; d.className = 'yw-phone-panel'; chat.appendChild(d);
    }
    var voice = q('aiPanelVoice');
    if (voice && !q('ywVoiceRolesPanel')) {
      var d2 = D.createElement('div'); d2.id = 'ywVoiceRolesPanel'; d2.className = 'yw-phone-panel'; voice.appendChild(d2);
    }
    renderBackupPanel(); renderVoicePanel(); repairBaseVoice();
  }
  W.YWPhone.reinject = injectPanels;
  W.YWPhone.renderVoicePanel = renderVoicePanel;
  W.YWPhone.debugSplit = splitTxtEntries;   /* 自检 */
  W.YWPhone.debugDocx = docxToText;         /* 自检 */
W.YWPhone.docxToText = docxToText;        /* v2.82 · 角色卡 DOCX 导入复用 */
W.YWPhone.pdfToText = pdfToText;          /* v2.82 · 角色卡 PDF 导入复用 */

  function boot() { injectCss(); injectPanels(); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 600); });
  else setTimeout(boot, 600);
  setTimeout(boot, 2600);
})();
