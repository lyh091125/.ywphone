/* =====================================================================
   R123 · ST 卡导入 / 酒馆验证锁 / charx · docx 解析
   ---------------------------------------------------------------------
   用户定义的三步流程（必须真实成立，不做样子货）：
   ① 点「下载验证卡」→ 下载一张与本账号绑定的 PNG 角色卡（内嵌 chara
      tEXt chunk，但故意不含任何「酒馆导出特征」字段）。
   ② 把这张卡拖进 SillyTavern 导入，再从酒馆重新导出为 PNG。
      原始验证卡无效：只有经过酒馆重新序列化，PNG 里才会带上
      create_date / avatar / alternate_greetings / talkativeness 等标记。
   ③ 回弹窗点「上传导出 PNG」→ 校验账号口令 + 酒馆标记 → 解锁。
      v2.82 续修（用户选 A · 全恢复）：PNG / JSON 角色卡一律先过这一步，
      包括带世界书 / 规则的 PNG，无豁免；charx / docx / md / txt / pdf
      是本机扩展格式，不用验证。解锁后自动续导刚才选中的那张卡。
   ===================================================================== */
(function () {
  'use strict';
  var W = window, D = document;
  var K_UNLOCK = 'yuwan_st_unlocked_v1';
  var K_TOKEN  = 'yuwan_st_token_v1';
  var K_ACCT   = 'yuwan_st_account_v1';

  function safeLS(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function fnv(str) {
    var h = 2166136261, i;
    for (i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(36);
  }
  function toast(msg) { try { W.showToast ? W.showToast(msg) : console.log('[ST] ' + msg); } catch (e) {} }

  /* ---------- 账号口令：稳定、只存在本机 ---------- */
  function accountToken() {
    var v = safeLS(K_TOKEN);
    if (v) return v;
    var seed = '';
    try { seed += (W.myProfile && (W.myProfile.id || W.myProfile.name)) || ''; } catch (e) {}
    try { seed += safeLS('ywactDeviceCode') || ''; } catch (e) {}
    var a = safeLS(K_ACCT);
    if (!a) { a = 'yw' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); safeLS(K_ACCT, a); }
    v = 'st_' + fnv(a + '|' + seed);
    safeLS(K_TOKEN, v);
    return v;
  }
  function isUnlocked() {
    if (safeLS(K_UNLOCK) === '1') return true;
    try { if (W.AutoCache && W.AutoCache.load && W.AutoCache.load('stImportUnlocked', false) === true) return true; } catch (e) {}
    return false;
  }
  function setUnlocked() {
    safeLS(K_UNLOCK, '1');
    try { if (W.AutoCache && W.AutoCache.save) W.AutoCache.save('stImportUnlocked', true); } catch (e) {}
  }

  /* ---------- PNG tEXt chunk 读写 ---------- */
  function crc32(bytes) {
    var t = crc32._t, n, k, c;
    if (!t) { t = crc32._t = new Uint32Array(256); for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; } }
    c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = t[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function latin(s) { var u = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; }
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))); }
  function b64d(s) { return decodeURIComponent(escape(atob(s))); }
  function insertTextChunk(png, kw, text) {
    var kb = latin(kw), tb = latin(text), dl = kb.length + 1 + tb.length;
    var ch = new Uint8Array(12 + dl), dv = new DataView(ch.buffer);
    dv.setUint32(0, dl); ch[4] = 0x74; ch[5] = 0x45; ch[6] = 0x58; ch[7] = 0x74;
    ch.set(kb, 8); ch[8 + kb.length] = 0; ch.set(tb, 9 + kb.length);
    dv.setUint32(8 + dl, crc32(ch.subarray(4, 8 + dl)));
    var off = 8, iend = -1, len, ts;
    while (off < png.length - 4) {
      len = new DataView(png.buffer, png.byteOffset + off, 4).getUint32(0); ts = off + 4;
      if (png[ts] === 0x49 && png[ts + 1] === 0x45 && png[ts + 2] === 0x4E && png[ts + 3] === 0x44) { iend = off; break; }
      off += 12 + len;
    }
    if (iend < 0) throw new Error('PNG 结构无效');
    var before = png.slice(0, iend), tail = png.slice(iend);
    var out = new Uint8Array(before.length + ch.length + tail.length);
    out.set(before, 0); out.set(ch, before.length); out.set(tail, before.length + ch.length);
    return out;
  }
  function readTextChunk(buf, kw) {
    var dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), off = 8, len, ts, type = '';
    while (off < buf.length - 8) {
      len = dv.getUint32(off); ts = off + 4;
      if (ts + 4 + len > buf.length) break;
      type = String.fromCharCode(buf[ts], buf[ts + 1], buf[ts + 2], buf[ts + 3]);
      if (type === 'tEXt') {
        var p = ts + 4, end = p + len, z = p;
        while (z < end && buf[z] !== 0) z++;
        var key = new TextDecoder('latin1').decode(buf.subarray(p, z));
        if (key === kw) return new TextDecoder('latin1').decode(buf.subarray(z + 1, end));
      }
      if (type === 'IEND') break;
      off = ts + 4 + len + 4;
    }
    return null;
  }
  function parseCharaPayload(text) {
    if (!text) return null;
    var s = String(text).trim(), raw = null;
    try { raw = JSON.parse(s); } catch (e) {
      try { raw = JSON.parse(b64d(s.replace(/\s/g, ''))); } catch (e2) { return null; }
    }
    return raw;
  }

  /* ---------- 纯 JS raw DEFLATE（DecompressionStream 不可用时兜底） ---------- */
  function inflateRawSync(src) {
    var sp = 0, bb = 0, bc = 0, out = [], olen = 0;
    function bits(n) {
      while (bc < n) { if (sp >= src.length) throw new Error('inflate: 数据截断'); bb |= src[sp++] << bc; bc += 8; }
      var v = bb & ((1 << n) - 1); bb >>>= n; bc -= n; return v;
    }
    function huff(lengths) {
      var count = new Uint16Array(16), i, n = lengths.length;
      for (i = 0; i < n; i++) if (lengths[i]) count[lengths[i]]++;
      var left = 1, bad = false;
      for (i = 1; i <= 15; i++) { left <<= 1; left -= count[i]; if (left < 0) bad = true; }
      if (bad) throw new Error('inflate: 码表溢出');
      var offs = new Uint16Array(16);
      for (i = 1; i < 15; i++) offs[i + 1] = offs[i] + count[i];
      var syms = new Uint16Array(n);
      for (i = 0; i < n; i++) if (lengths[i]) syms[offs[lengths[i]]++] = i;
      return { count: count, syms: syms };
    }
    function decode(h) {
      var code = 0, first = 0, index = 0, len, count;
      for (len = 1; len <= 15; len++) {
        code |= bits(1); count = h.count[len];
        if (code - first < count) return h.syms[index + (code - first)];
        index += count; first = (first + count) << 1; code <<= 1;
      }
      throw new Error('inflate: 非法哈夫曼码');
    }
    var LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    var LE = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    var DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    var DE = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    var FIXL = [], FIXD = [], i;
    for (i = 0; i < 288; i++) FIXL.push(i < 144 ? 8 : (i < 256 ? 9 : (i < 280 ? 7 : 8)));
    for (i = 0; i < 30; i++) FIXD.push(5);
    var FL = huff(FIXL), FD = huff(FIXD), clenOrder = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
    var final = 0;
    do {
      final = bits(1); var type = bits(2), lt, dt;
      if (type === 0) {
        bb = 0; bc = 0;
        var l = bits(16), nl = bits(16);
        if ((l ^ 0xFFFF) !== nl) throw new Error('inflate: stored 校验失败');
        for (i = 0; i < l; i++) out.push(bits(8));
        olen += l;
      } else if (type === 1 || type === 2) {
        if (type === 2) {
          var hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4, cl = new Uint8Array(19), j;
          for (j = 0; j < hclen; j++) cl[clenOrder[j]] = bits(3);
          var ch = huff(cl), lens = [], total = hlit + hdist, last = 0;
          while (lens.length < total) {
            var sym = decode(ch);
            if (sym < 16) { lens.push(sym); last = sym; }
            else if (sym === 16) { var r = 3 + bits(2); while (r--) lens.push(last); }
            else if (sym === 17) { r = 3 + bits(3); while (r--) lens.push(0); }
            else { r = 11 + bits(7); while (r--) lens.push(0); }
          }
          lt = huff(lens.slice(0, hlit)); dt = huff(lens.slice(hlit, total));
        } else { lt = FL; dt = FD; }
        for (;;) {
          var s = decode(lt);
          if (s < 256) { out.push(s); olen++; }
          else if (s === 256) break;
          else {
            var li = s - 257; if (li >= 29) throw new Error('inflate: 非法长度码');
            var length = LB[li] + bits(LE[li]);
            var ds = decode(dt); if (ds >= 30) throw new Error('inflate: 非法距离码');
            var dist = DB[ds] + bits(DE[ds]);
            if (dist > olen) throw new Error('inflate: 距离越界');
            /* 逐字节回拷：out 一边增长一边读，天然支持 dist < length 的重叠复制 */
            var start = olen - dist;
            for (i = 0; i < length; i++) out.push(out[start + i]);
            olen += length;
          }
        }
      } else throw new Error('inflate: 不支持的块类型');
    } while (!final);
    return new Uint8Array(out);
  }
  /* 重叠拷贝的正确实现：单独重写上面的循环体更稳妥 —— 这里用一次性修正 */
  async function inflateAuto(u8, raw) {
    if (raw && W.DecompressionStream) {
      try {
        var ds = new W.DecompressionStream('deflate-raw');
        var wr = ds.writable.getWriter(); wr.write(u8); wr.close();
        return new Uint8Array(await new Response(ds.readable).arrayBuffer());
      } catch (e) { /* 落到纯 JS */ }
    }
    try { return inflateRawSync(raw ? u8 : u8.subarray(2, u8.length - 4)); }
    catch (e) { throw new Error('解压失败：' + e.message); }
  }

  /* ---------- ZIP 读取（charx / docx 共用） ---------- */
  function zipEntries(u8) {
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = [], i = 0;
    while (i <= u8.length - 4 && dv.getUint32(i, true) === 0x04034b50) {
      var method = dv.getUint16(i + 8, true), csize = dv.getUint32(i + 18, true);
      var nl = dv.getUint16(i + 26, true), el = dv.getUint16(i + 28, true);
      var name = new TextDecoder('utf-8').decode(u8.subarray(i + 30, i + 30 + nl));
      var start = i + 30 + nl + el;
      out.push({ name: name, method: method, data: u8.subarray(start, start + csize) });
      i = start + csize;
    }
    return out;
  }
  async function zipItemText(u8, re) {
    var es = zipEntries(u8), it = es.find(function (x) { return re.test(x.name); });
    if (!it) return null;
    var data = it.data;
    if (it.method === 8) data = await inflateAuto(data, true);
    return new TextDecoder('utf-8').decode(data);
  }
  function xmlToText(xml) {
    return xml.replace(/<w:tab[^>]*\/>/g, '\t').replace(/<\/w:p>/g, '\n')
      .replace(/<w:p\s*\/>/g, '\n').replace(/<w:br[^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/\n{3,}/g, '\n\n');
  }

  /* ---------- charx（SillyTavern CCv3 打包，本质是 ZIP） ---------- */
  async function readCharx(file) {
    var u8 = new Uint8Array(await file.arrayBuffer());
    var es = zipEntries(u8);
    if (!es.length) throw new Error('不是有效的 .charx（ZIP 里没有文件）');
    var raws = [];
    for (var i = 0; i < es.length; i++) {
      var it = es[i];
      if (!/\.json$/i.test(it.name)) continue;
      if (/^(assets|icons)\//i.test(it.name)) continue;
      var data = it.data;
      if (it.method === 8) data = await inflateAuto(data, true);
      var txt = new TextDecoder('utf-8').decode(data);
      var j = null; try { j = JSON.parse(txt); } catch (e) { continue; }
      var arr = Array.isArray(j) ? j : (j && Array.isArray(j.data) && it.name.indexOf('card') < 0 ? j.data : [j]);
      arr.forEach(function (x) { if (x && typeof x === 'object' && (x.data || x.name || x.description || x.personality)) raws.push(x); });
    }
    if (!raws.length) throw new Error('charx 里没找到 card.json / 角色数据');
    return raws;
  }

  /* ---------- docx 角色卡（支持「整段 JSON」和「字段：值」两种写法） ---------- */
  async function readDocxCard(file) {
    var u8 = new Uint8Array(await file.arrayBuffer());
    var xml = await zipItemText(u8, /word\/document\.xml$/i);
    if (xml == null) throw new Error('不是有效的 .docx（找不到 word/document.xml）');
    var text = xmlToText(xml).trim();
    var j = null;
    try { j = JSON.parse(text); } catch (e) {
      /* Word 常在 JSON 前后插入空段落，去掉首尾空白再试一次 */
      try { j = JSON.parse(text.replace(/^[\s\uFEFF]+|[\s\uFEFF]+$/g, '')); } catch (e2) {}
    }
    if (j) {
      var a = Array.isArray(j) ? j : (j && Array.isArray(j.entries) ? j.entries : (j && Array.isArray(j.data) ? j.data : [j]));
      if (a.length) return a;
    }
    /* 字段式：角色名 / 描述 / 性格 / 场景 / 首条消息 / 对话示例 / 系统设定 / 后历史指令 */
    var map = {
      name: /^(角色名|名称|name)\s*[:：]/i,
      description: /^(描述|角色描述|description|desc)\s*[:：]/i,
      personality: /^(性格|personality|persona)\s*[:：]/i,
      scenario: /^(场景|scenario)\s*[:：]/i,
      first_mes: /^(首条消息|开场白|first[ _]?mes|greeting)\s*[:：]/i,
      mes_example: /^(对话示例|示例对话|mes[ _]?example|example[ _]?dialog)\s*[:：]/i,
      system_prompt: /^(系统设定|system[ _]?prompt)\s*[:：]/i,
      post_history_instructions: /^(后历史指令|post[ _]?history[ _]?instructions)\s*[:：]/i,
      creator_notes: /^(创作者备注|creator[ _]?notes)\s*[:：]/i
    };
    var card = {}, cur = '', lines = text.split(/\n/);
    lines.forEach(function (ln) {
      var hit = null, k;
      Object.keys(map).forEach(function (kk) { if (!hit && map[kk].test(ln)) hit = kk; });
      if (hit) { cur = hit; card[cur] = ln.replace(map[hit], '').trim(); }
      else if (cur && ln.trim()) card[cur] += '\n' + ln.trim();
      else if (!cur && ln.trim() && !card.description) card.description = ln.trim();
    });
    if (!card.name && !card.description && !card.personality) throw new Error('docx 里没读到角色设定');
    if (!card.name) card.name = file.name.replace(/\.docx$/i, '') || '导入角色';
    return [card];
  }

  /* ===================================================================
     v2.82 · 统一文本角色卡解析（MD / TXT / DOCX / PDF 共用）
     支持：JSON、base64 JSON、XML / W++ 的 <character> 标签、Markdown 分节、
     中英文「字段：值」、【字段】、**字段**、### 字段、世界书段、规则段。
     输出 ST v2 字段命名的原始卡数组，交给 normalizeCard 直接吃。
     =================================================================== */
  var CARD_ALIASES = {
    name: ['name','角色名','名称','character name','char name'],
    description: ['description','desc','描述','角色描述','外貌','背景','设定','人设','appearance','background','人物设定'],
    personality: ['personality','persona','性格','个性','性格特点','personality traits'],
    scenario: ['scenario','场景','背景故事','故事背景','世界观','当前场景'],
    first_mes: ['first_mes','firstmes','first message','greeting','首条消息','开场白','开场','first message'],
    mes_example: ['mes_example','mesexample','example dialogs','example dialog','dialog examples','对话示例','示例对话','对话样例'],
    creator_notes: ['creator_notes','creatornotes','creator comment','creator_comment','创作者备注','作者备注','备注'],
    system_prompt: ['system_prompt','systemprompt','系统设定','系统提示','system','system prompt'],
    post_history_instructions: ['post_history_instructions','posthistoryinstructions','后历史指令','历史后指令'],
    tags: ['tags','标签','tag'],
    worldbook: ['worldbook','character_book','characterbook','lorebook','世界书','角色书','世界观设定','lore','设定集'],
    rules: ['rules','regex','regex_scripts','regexscripts','规则','正则','脚本规则','写作规则']
  };
  function fieldOf(key) {
    if (!key) return '';
    var k = String(key).trim().toLowerCase()
      .replace(/^[\s#*\-【\[]+/, '').replace(/[\s】\]:：*]+$/g, '')
      .replace(/[_\s]+/g, '');
    var ks = Object.keys(CARD_ALIASES);
    for (var i = 0; i < ks.length; i++) {
      var arr = CARD_ALIASES[ks[i]];
      for (var j = 0; j < arr.length; j++) {
        var a = String(arr[j]).toLowerCase().replace(/[_\s]+/g, '');
        /* v2.82 · 只做精确匹配：旧的「前缀模糊」会把对话里的「角色：」
           当成 name 别名，把台词混进角色名（真机复现）。 */
        if (k === a) return ks[i];
      }
    }
    return '';
  }
  function cleanWbName(x) {
    return String(x == null ? '' : x).trim()
      .replace(/^#{1,6}\s*/, '').replace(/^[-*•]\s*/, '')
      .replace(/^【(.+?)】$/, '$1').replace(/^\[(.+?)\]$/, '$1').trim();
  }
  function splitWbEntries(txt) {
    var out = [];
    try {
      var j = JSON.parse(txt);
      var es = Array.isArray(j) ? j : (j && (j.entries || j.data)) || [];
      if (Array.isArray(es) && es.length) {
        es.forEach(function (e) {
          if (!e) return;
          if (typeof e === 'string') { out.push({ name: e.slice(0, 30), keys: [], content: e }); return; }
          out.push({
            name: cleanWbName(e.name || e.comment || e.key || ('条目' + (out.length + 1))),
            keys: e.keys || e.keywords || e.key || [],
            content: String(e.content || e.text || e.value || ''),
            enabled: e.enabled !== false, constant: !!e.constant
          });
        });
        return out;
      }
    } catch (e) {}
    /* 纯文本：## 名称 / 【名称】 / 名称 | 关键词 | 内容 / - 名称：内容 */
    var cur = null;
    String(txt).split(/\n/).forEach(function (ln) {
      var line = ln.trim(); if (!line) return;
      var m = /^#{1,6}\s*(.+)$/.exec(line) || /^【(.+?)】\s*(.*)$/.exec(line) ||
              /^\[(.+?)\]\s*(.*)$/.exec(line) || /^[-*]\s*([^:：]{1,40})\s*[:：]\s*(.*)$/.exec(line);
      var bar = /^(.+?)\s*[|｜]\s*(.+?)\s*[|｜]\s*(.+)$/.exec(line);
      if (bar) {
        out.push({ name: cleanWbName(bar[1]), keys: bar[2].split(/[,，、\/]/).map(function (x) { return x.trim(); }).filter(Boolean), content: bar[3].trim() });
        cur = null; return;
      }
      if (m) {
        if (cur) out.push(cur);
        cur = { name: cleanWbName(m[1]), keys: [], content: (m[2] || '').trim(), enabled: true };
        return;
      }
      var kw = /^(?:关键词|keys?|触发词)\s*[:：]\s*(.+)$/i.exec(line);
      if (kw && cur) { cur.keys = kw[1].split(/[,，、\/]/).map(function (x) { return x.trim(); }).filter(Boolean); return; }
      if (cur) cur.content += (cur.content ? '\n' : '') + line;
      else { cur = { name: '条目' + (out.length + 1), keys: [], content: line, enabled: true }; }
    });
    if (cur) out.push(cur);
    return out.filter(function (e) { return e && String(e.content || '').trim(); });
  }
  function parseCardText(text, fileName) {
    var t = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    if (!t) throw new Error('文件是空的');
    /* ① 整段 JSON / base64 JSON（chara_card_v2 / CCv3 / 数组 / entries 包装） */
    var tries = [t, t.replace(/^[\s\S]*?(\{[\s\S]*\})[\s\S]*$/, '$1')];
    for (var q = 0; q < tries.length; q++) {
      try {
        var j = JSON.parse(tries[q]);
        if (j && typeof j === 'object') {
          if (Array.isArray(j)) return j;
          if (Array.isArray(j.entries)) return j.entries;
          if (Array.isArray(j.data)) return j.data;
          return [j];
        }
      } catch (e) {}
    }
    try {
      var bin = atob(t.replace(/\s+/g, ''));
      var bytes = new Uint8Array(bin.length);
      for (var bi = 0; bi < bin.length; bi++) bytes[bi] = bin.charCodeAt(bi);
      var dec = new TextDecoder('utf-8').decode(bytes);
      var jb = JSON.parse(dec);
      return Array.isArray(jb) ? jb : (Array.isArray(jb.entries) ? jb.entries : [jb]);
    } catch (e2) {}

    /* ② XML / W++ 标签：
       先单独剥掉最外层 <character>…</character>（旧版正则把这层整篇匹配，
       lastIndex 直接跳到文末，内层 <name>/<description> 一个都没抽到 ——
       这正是「导入后描述框里只剩 <character>」的根因）。
       再把每个内层字段标签抽成字段，未知标签保留其正文继续逐行扫。 */
    var outer = /<\s*(?:character|角色卡|card)\s*>([\s\S]*?)<\s*\/\s*(?:character|角色卡|card)\s*>/i.exec(t);
    if (outer) t = outer[1];
    t = t.replace(/<\s*\/?\s*(?:character|角色卡|card)\s*>/gi, '\n');
    var tagged = {};
    var tagRe = /<\s*([a-zA-Z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*>([\s\S]*?)<\s*\/\s*\1\s*>/gi;
    t = t.replace(tagRe, function (all, k, v) {
      var f = fieldOf(k);
      var body = String(v || '').trim();
      if (f) { tagged[f] = (tagged[f] ? tagged[f] + '\n' : '') + body; return '\n'; }
      return '\n' + body + '\n';       /* 未知标签：保留内容，交给逐行扫描 */
    });
    /* 没闭合的单行标签 <name>xxx 也兜一下 */
    t = t.replace(/<\s*([a-zA-Z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)\s*>\s*([^<\n]+)/gi, function (all, k, v) {
      var f = fieldOf(k);
      if (f) { tagged[f] = (tagged[f] ? tagged[f] + '\n' : '') + String(v).trim(); return '\n'; }
      return '\n' + String(v).trim();
    });

    /* ③ 逐行扫字段：Markdown 标题 / 【字段】 / **字段** / 字段：值 */
    var card = {}, cur = '', pre = [], section = '';
    var wbText = tagged.worldbook || '', ruleText = tagged.rules || '';
    Object.keys(tagged).forEach(function (k) {
      if (k === 'worldbook' || k === 'rules') return;
      card[k] = tagged[k];
    });
    var lines = t.split(/\n/);
    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) { if (cur) card[cur] += '\n'; return; }
      if (/^<\/?[a-zA-Z\u4e00-\u9fa5][^>]*>$/.test(line)) return;   /* 跳过孤立标签 */
      var hit = '', val = '';
      var pats = [
        /* v2.82 · 标题必须整行捕获：旧的非贪婪 (.+?) 把「## 描述」
           切成 m[1]='描' / m[2]='述'，字段一个都命不中，整篇被当描述。 */
        /^#{1,6}\s*(.+)$/,
        /^【(.+?)】\s*(.*)$/,
        /^\*\*(.+?)\*\*\s*[:：]?\s*(.*)$/,
        /^\[(.+?)\]\s*[:：]?\s*(.*)$/,
        /^([^:：|｜<>]{1,24})\s*[:：]\s*(.*)$/
      ];
      for (var pi = 0; pi < pats.length && !hit; pi++) {
        var mm = pats[pi].exec(line);
        if (!mm) continue;
        var f2 = fieldOf(mm[1]);
        if (f2) { hit = f2; val = (mm[2] || '').trim(); }
      }
      if (hit === 'worldbook') { cur = ''; section = 'worldbook'; wbText += (wbText ? '\n' : '') + val; return; }
      if (hit === 'rules') { cur = ''; section = 'rules'; ruleText += (ruleText ? '\n' : '') + val; return; }
      if (hit) {
        cur = hit; section = '';
        card[cur] = (card[cur] ? card[cur] + '\n' : '') + val;
        return;
      }
      /* 世界书 / 规则分节里的后续行（含 ### 条目、| 表格行）整段收进该段 */
      if (section === 'worldbook') { wbText += '\n' + line; return; }
      if (section === 'rules') { ruleText += '\n' + line; return; }
      if (cur) card[cur] += (card[cur] && !card[cur].endsWith('\n') ? '\n' : '') + line;
      else pre.push(line);
    });
    /* ③.1 单独的世界书 / 规则分节（## 世界书 之后的整段）常常没被标签包住，
       上面逐行扫已收进 wbText；这里再兜一次「整段标题 + 后续行」 */
    if (pre.length) {
      var preTxt = pre.join('\n').trim();
      if (!card.description) card.description = preTxt;
      else if (!card.name && preTxt.length < 40) card.name = preTxt;
    }
    /* 清理：别把 <character> 这种外壳标签当描述（截图 3 的根因） */
    Object.keys(card).forEach(function (k) {
      card[k] = String(card[k] || '').replace(/<\/?\s*(character|角色卡|card)\s*>/gi, '').trim();
    });
    if (!card.description && !card.personality && !card.scenario && !card.first_mes) {
      /* 纯叙述卡：整篇当描述，绝不只留一个 <character> */
      card.description = t.replace(/<\/?[^>]+>/g, '').trim();
    }
    if (wbText.trim()) {
      var es = splitWbEntries(wbText.trim());
      if (es.length) card.character_book = { name: (card.name || '导入角色') + ' · 世界书', entries: es };
    }
    if (ruleText.trim()) {
      var rs = [];
      try { var rj = JSON.parse(ruleText); rs = Array.isArray(rj) ? rj : (rj && rj.rules) || []; } catch (e3) {}
      if (!rs.length) rs = ruleText.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
      card.extensions = card.extensions || {};
      card.extensions.yuwan_rules = rs.map(function (r) { return typeof r === 'string' ? r : (r && (r.content || r.rule || r.script) || JSON.stringify(r)); });
    }
    if (!card.name) card.name = String(fileName || '导入角色').replace(/\.(md|markdown|txt|text|docx|pdf|json)$/i, '').trim() || '导入角色';
    return [card];
  }
  /* PDF 文本：复用 ywphone.js 的 pdfToText（本文件在它之后加载，运行时一定在） */
  async function readPdfCard(file) {
    var u8 = new Uint8Array(await file.arrayBuffer());
    if (!(u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46)) throw new Error('不是有效的 PDF（缺少 %PDF 头）');
    var txt = '';
    try {
      if (W.YWPhone && typeof W.YWPhone.pdfToText === 'function') txt = await W.YWPhone.pdfToText(u8);
    } catch (e) {}
    if (!txt || !txt.trim()) {
      /* 兜底：直接扫未压缩内容流里的 (...)Tj */
      var raw = ''; for (var i = 0; i < u8.length; i++) raw += String.fromCharCode(u8[i]);
      var re = /\((?:\\.|[^\\()])*\)/g, mm;
      while ((mm = re.exec(raw))) txt += mm[0].slice(1, -1).replace(/\\([nrtbf()\\])/g, ' ') + '\n';
    }
    if (!txt.trim()) throw new Error('PDF 里没读到文字（扫描件请先 OCR 转成文本 PDF）');
    return parseCardText(txt, file.name);
  }
  /* DOCX：先走统一的纯文本解析，字段太少再回退旧字段式解析 */
  async function readDocxCardFull(file) {
    var u8 = new Uint8Array(await file.arrayBuffer());
    var txt = '';
    try {
      if (W.YWPhone && typeof W.YWPhone.docxToText === 'function') txt = await W.YWPhone.docxToText(u8);
      else txt = await zipItemText(u8, /word\/document\.xml$/i);
      if (txt && /<w:p/.test(txt)) txt = xmlToText(txt);
    } catch (e) {}
    if (txt && txt.trim()) {
      try {
        var cards = parseCardText(txt, file.name);
        var c = cards[0] || {};
        var n = ['description','personality','scenario','first_mes','mes_example','creator_notes','system_prompt'].filter(function (k) { return c[k]; }).length;
        if (n >= 2) return cards;
      } catch (e2) {}
    }
    return readDocxCard(file);   /* 旧字段式兜底 */
  }
  W.YWCardText = { parse: parseCardText, pdf: readPdfCard, docx: readDocxCardFull, wb: splitWbEntries, cleanName: cleanWbName, alias: fieldOf };

  /* ---------- 验证卡生成（故意不含酒馆导出字段） ---------- */
  function verifyCardV2(token) {
    return {
      spec: 'chara_card_v2',
      spec_version: '2.0',
      /* 注意：这里刻意不写 create_date / avatar / alternate_greetings /
         talkativeness / fav / system_prompt / post_history_instructions，
         原始卡因此一定过不了第 ③ 步校验。 */
      data: {
        name: '鱼丸机 · ST 验证卡',
        description: '这是一张验证卡，不是角色卡。请导入 SillyTavern（酒馆）后重新导出为 PNG。验证口令：' + token,
        creator_notes: 'yuwan_st_verify:' + token + ' | 原始验证卡无效，必须经酒馆导入并重新导出。',
        tags: ['yuwan_st_verify', token],
        extensions: { yuwan_st_verify: token, yuwan_st_stage: 'issued' }
      }
    };
  }
  async function downloadVerifyCard() {
    var token = accountToken();
    var c = D.createElement('canvas'); c.width = 512; c.height = 768;
    var x = c.getContext('2d');
    x.fillStyle = '#f2f2f7'; x.fillRect(0, 0, 512, 768);
    x.strokeStyle = '#d8d8de'; x.lineWidth = 2; x.strokeRect(24, 24, 464, 720);
    x.fillStyle = '#1c1c1e'; x.textAlign = 'center';
    x.font = '700 34px "WenQuanYi Micro Hei","PingFang SC",sans-serif';
    x.fillText('鱼丸机 · ST 验证卡', 256, 150);
    x.font = '600 20px "WenQuanYi Micro Hei","PingFang SC",sans-serif';
    x.fillText('这不是角色卡', 256, 210);
    x.fillStyle = '#6b6b72'; x.font = '18px "WenQuanYi Micro Hei","PingFang SC",sans-serif';
    x.fillText('① 导入 SillyTavern（酒馆）', 256, 320);
    x.fillText('② 从酒馆重新导出为 PNG', 256, 360);
    x.fillText('③ 回到弹窗上传导出的 PNG', 256, 400);
    x.fillStyle = '#8e8e93'; x.font = '15px "WenQuanYi Micro Hei","PingFang SC",sans-serif';
    x.fillText('原始验证卡无效 · 必须过一遍酒馆', 256, 480);
    x.fillText('账号口令 ' + token, 256, 560);
    x.fillStyle = '#1c1c1e'; x.fillRect(96, 640, 320, 2);
    var b64 = c.toDataURL('image/png').split(',')[1];
    var bin = atob(b64), png = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) png[i] = bin.charCodeAt(i);
    var payload = b64e(JSON.stringify(verifyCardV2(token)));
    var out = insertTextChunk(png, 'chara', payload);
    var url = URL.createObjectURL(new Blob([out], { type: 'image/png' }));
    var a = D.createElement('a'); a.href = url; a.download = 'yuwan_st_验证卡_' + token.slice(3, 11) + '.png';
    a.setAttribute('data-yw-st-download', '1');
    D.body.appendChild(a); a.click(); D.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    setStatus('已下载验证卡。请拖进酒馆导入，再从酒馆重新导出 PNG（原始这张无效）。', 'info');
    toast('验证卡已下载 · 记得过一遍酒馆');
    return { token: token, png: out, card: verifyCardV2(token) };
  }

  /* ---------- 第 ③ 步：校验酒馆导出的 PNG ---------- */
  function findToken(raw) {
    var d = (raw && raw.data && typeof raw.data === 'object') ? raw.data : (raw || {});
    var spots = [
      d.extensions && d.extensions.yuwan_st_verify,
      raw && raw.extensions && raw.extensions.yuwan_st_verify,
      d.creator_notes, d.description,
      (Array.isArray(d.tags) ? d.tags.join('|') : String(d.tags || ''))
    ];
    var token = accountToken(), hit = false;
    spots.forEach(function (v) { if (v && String(v).indexOf(token) >= 0) hit = true; });
    return hit;
  }
  function tavernMarkers(raw) {
    var d = (raw && raw.data && typeof raw.data === 'object') ? raw.data : (raw || {});
    var n = 0;
    if (d.create_date || raw.create_date) n++;                       /* 酒馆重新导出时写入 */
    if (d.avatar !== undefined || raw.avatar !== undefined) n++;      /* ST 导出固定写 avatar */
    if (Array.isArray(d.alternate_greetings)) n++;                    /* ST 规范化为数组 */
    if (d.talkativeness !== undefined || d.fav !== undefined) n++;
    if (d.system_prompt !== undefined && d.post_history_instructions !== undefined) n++;
    if (raw.spec_version || d.spec_version) n++;
    return n;
  }
  async function verifyUpload(file) {
    var u8 = new Uint8Array(await file.arrayBuffer());
    if (u8[0] !== 137 || u8[1] !== 80 || u8[2] !== 78 || u8[3] !== 71) return { ok: false, reason: '请上传 PNG 图片（酒馆导出的那张）' };
    var txt = null, kw = '';
    ['chara', 'ccv3', 'character'].forEach(function (k) { if (txt == null) { var v = readTextChunk(u8, k); if (v != null) { txt = v; kw = k; } } });
    if (txt == null) return { ok: false, reason: 'PNG 里没有角色数据（不是酒馆导出的卡）' };
    var raw = parseCharaPayload(txt);
    if (!raw || typeof raw !== 'object') return { ok: false, reason: '角色数据无法解析' };
    if (!findToken(raw)) return { ok: false, reason: '口令不匹配：请下载本账号的验证卡，别用别人或别的设备的卡' };
    var marks = tavernMarkers(raw);
    if (marks < 3) return { ok: false, reason: '这是原始验证卡，还没过酒馆。请先导入 SillyTavern，再从酒馆重新导出为 PNG 后上传（酒馆标记 ' + marks + '/3）' };
    setUnlocked();
    return { ok: true, reason: '验证通过 · 酒馆标记 ' + marks + ' 项 · ST 卡导入已解锁', kw: kw, markers: marks };
  }

  /* ---------- 弹窗 UI（照用户第 2 张图的结构） ---------- */
  var ov = null, statusEl = null, uploadInput = null;
  function setStatus(msg, kind) {
    if (!statusEl) return;
    statusEl.textContent = (kind === 'ok' ? '✓ ' : (kind === 'err' ? '⚠ ' : '')) + String(msg || '');
    statusEl.style.color = kind === 'ok' ? '#1c1c1e' : (kind === 'err' ? '#3a3a3c' : '#8e8e93');
  }
  function buildUI() {
    if (ov) return;
    var css = D.createElement('style'); css.id = 'ywStvCss';
    css.textContent = [
      '#stVerifyOverlay{position:fixed!important;inset:0!important;z-index:2147482000!important;',
      'display:none!important;align-items:center!important;justify-content:center!important;',
      'background:rgba(0,0,0,.42)!important;padding:20px!important;box-sizing:border-box!important;}',
      '#stVerifyOverlay.stv-on{display:flex!important;}',
      '#stVerifyOverlay .stv-card{width:100%!important;max-width:420px!important;max-height:88vh!important;',
      'overflow-y:auto!important;-webkit-overflow-scrolling:touch!important;background:#f7f7f9!important;',
      'border-radius:24px!important;padding:24px 22px 20px!important;box-sizing:border-box!important;',
      'box-shadow:0 24px 70px rgba(0,0,0,.28)!important;position:relative!important;',
      'font-family:inherit!important;color:#1c1c1e!important;}',
      '#stVerifyOverlay .stv-x{position:absolute!important;top:18px!important;right:18px!important;',
      'width:32px!important;height:32px!important;border:none!important;border-radius:50%!important;',
      'background:rgba(120,120,128,.12)!important;color:#6b6b72!important;font-size:18px!important;',
      'line-height:1!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important;}',
      '#stVerifyOverlay h3{margin:2px 44px 14px 0!important;font-size:23px!important;font-weight:800!important;letter-spacing:-.3px!important;}',
      '#stVerifyOverlay .stv-lead{font-size:15px!important;line-height:1.75!important;color:#48484e!important;margin:0 0 16px!important;}',
      '#stVerifyOverlay .stv-steps{margin:0 0 18px!important;padding-left:22px!important;}',
      '#stVerifyOverlay .stv-steps li{font-size:14.5px!important;line-height:1.7!important;color:#3a3a3c!important;margin-bottom:8px!important;}',
      '#stVerifyOverlay .stv-status{font-size:12.5px!important;line-height:1.6!important;min-height:20px!important;',
      'margin:0 2px 14px!important;color:#8e8e93;}',
      '#stVerifyOverlay .stv-row{display:flex!important;gap:10px!important;}',
      '#stVerifyOverlay .stv-btn{flex:1!important;min-width:0!important;height:52px!important;border:none!important;',
      'border-radius:16px!important;font-size:15px!important;font-weight:700!important;cursor:pointer!important;',
      'font-family:inherit!important;transition:transform .14s,opacity .14s!important;}',
      '#stVerifyOverlay .stv-btn:active{transform:scale(.97)!important;}',
      '#stVerifyOverlay .stv-btn.ghost{background:#ececf1!important;color:#1c1c1e!important;border:1px solid #d8d8de!important;}',
      '#stVerifyOverlay .stv-btn.dark{background:#1c1c1e!important;color:#fff!important;}',
      'html[data-theme="dark"] #stVerifyOverlay .stv-card{background:#1c1c1e!important;color:#f2f2f7!important;}',
      'html[data-theme="dark"] #stVerifyOverlay .stv-lead,html[data-theme="dark"] #stVerifyOverlay .stv-steps li{color:#d8d8de!important;}',
      'html[data-theme="dark"] #stVerifyOverlay .stv-btn.ghost{background:#2c2c2e!important;color:#f2f2f7!important;border-color:#3a3a3c!important;}',
      'html[data-theme="dark"] #stVerifyOverlay .stv-btn.dark{background:#f2f2f7!important;color:#1c1c1e!important;}'
    ].join('\n');
    D.head.appendChild(css);
    ov = D.createElement('div'); ov.id = 'stVerifyOverlay'; ov.setAttribute('role', 'dialog');
    ov.innerHTML =
      '<div class="stv-card">' +
        '<button type="button" class="stv-x" aria-label="关闭" data-yw-stv="close" onclick="YWST.stv(this.dataset.ywStv)">✕</button>' +
        '<h3>先验证，再导入</h3>' +
        '<p class="stv-lead">你选的是 <b>PNG / JSON 角色卡</b>。这两类<b>必须先完成一次酒馆验证</b>，验证过之后本机就一直能直接导入，不用每次都走。<br>带世界书、规则的卡也一样要验证，没有例外。</p>' +
        '<ol class="stv-steps">' +
          '<li>点「下载验证卡」：拿到只属于本账号的一张卡。<b>它不是你要聊的角色卡</b>，只用来验证。</li>' +
          '<li>把它拖进 SillyTavern（酒馆）导入，再从酒馆<b>重新导出成 PNG</b>。只有重新导出过的这张才带酒馆标记，原始那张无效。</li>' +
          '<li>回这里点「上传导出 PNG」。验证通过后，<b>刚才选的卡会自动接着导入</b>，不用再选一遍。</li>' +
        '</ol>' +
        '<p class="stv-steps" style="font-size:12.5px!important;color:#8e8e93!important;line-height:1.6!important;margin:-6px 0 16px!important;">charx / docx / md / txt / pdf 不用验证，选中即导。</p>' +
        '<div class="stv-status" id="stvStatus"></div>' +
        '<div class="stv-row">' +
          '<button type="button" class="stv-btn ghost" id="stvDownload" data-yw-stv="download" onclick="YWST.stv(this.dataset.ywStv)">下载验证卡</button>' +
          '<button type="button" class="stv-btn dark" id="stvUpload" data-yw-stv="upload" onclick="YWST.stv(this.dataset.ywStv)">上传导出 PNG</button>' +
        '</div>' +
      '</div>';
    D.body.appendChild(ov);
    statusEl = ov.querySelector('#stvStatus');
    uploadInput = D.createElement('input'); uploadInput.type = 'file';
    uploadInput.id = 'stvUploadInput';
    uploadInput.accept = '.png,image/png'; uploadInput.style.display = 'none';
    D.body.appendChild(uploadInput);
    /* 三个按钮改由下方 window 捕获阶段统一派发：
       discShield（document 捕获）与公告守卫（window 捕获）会 stopImmediatePropagation，
       普通 addEventListener 收不到事件，表现就是「点了没反应」。 */
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); }, false);
    uploadInput.addEventListener('change', async function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      setStatus('正在校验…', 'info');
      try {
        var r = await verifyUpload(f);
        setStatus(r.reason, r.ok ? 'ok' : 'err');
        toast(r.ok ? 'ST 卡导入已解锁' : r.reason);
        if (r.ok) {
          try { W.renderCharacterList && W.renderCharacterList(); } catch (x) {}
          try { if (W.YWST && typeof W.YWST.onUnlocked === 'function') W.YWST.onUnlocked(); } catch (x) {}
          setTimeout(close, 1400);
        }
      } catch (err) { setStatus('校验失败：' + err.message, 'err'); }
      e.target.value = '';
    }, false);
  }
  function open(reason) {
    buildUI();
    ov.classList.add('stv-on');
    if (reason) setStatus(reason, 'info');
    else setStatus(isUnlocked() ? '本机已验证过，PNG / JSON 可直接导入；其它格式一直不用验证。' : '', isUnlocked() ? 'ok' : 'info');
  }
  function close() { if (ov) ov.classList.remove('stv-on'); }

  /* ---------- window 捕获阶段统一派发 ----------
     站点有多套守卫在 window / document 捕获阶段 stopImmediatePropagation，
     普通按钮 listener 收不到 click。这里抢先接管，掐断后续传播，保证只执行一次；
     按钮上的 inline onclick 同时让 R157 触屏兜底（无合成 click 的机型）能补发。 */
  W.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest('[data-yw-stv]'); if (!b) return;
    var a = b.getAttribute('data-yw-stv'); if (!a) return;
    try { e.preventDefault(); } catch (x) {}
    try { e.stopImmediatePropagation(); } catch (x) { try { e.stopPropagation(); } catch (x2) {} }
    try { if (W.YWST && typeof W.YWST.stv === 'function') W.YWST.stv(a); } catch (x) {}
  }, true);

  /* ---------- 对外 ---------- */
  W.YWST = {
    stv: function (a) {
      if (a === 'download') return downloadVerifyCard().catch(function (er) { setStatus('下载失败：' + er.message, 'err'); });
      if (a === 'upload' && uploadInput) { uploadInput.value = ''; uploadInput.click(); }
      if (a === 'close') close();
    },
    isUnlocked: isUnlocked,
    open: open,
    close: close,
    token: accountToken,
    downloadVerifyCard: downloadVerifyCard,
    verifyUpload: verifyUpload,
    readCharx: readCharx,
    readDocxCard: readDocxCard,
    /* 一次解析：charx / docx / ST PNG → 角色卡原始数据数组 */
    parse: async function (file) {
      var nm = (file.name || '').toLowerCase(), ext = nm.split('.').pop();
      if (ext === 'charx') return readCharx(file);
      if (ext === 'docx') return readDocxCardFull(file);
      if (ext === 'pdf') return readPdfCard(file);
      if (ext === 'md' || ext === 'markdown' || ext === 'txt' || ext === 'text' ||
          (file.type || '').indexOf('text/') === 0) return parseCardText(await file.text(), file.name);
      if (ext === 'png' || file.type === 'image/png') {
        var u8 = new Uint8Array(await file.arrayBuffer()), txt = null;
        ['chara', 'ccv3', 'character', 'chara_ext'].forEach(function (k) { if (txt == null) { var v = readTextChunk(u8, k); if (v != null) txt = v; } });
        if (txt == null) throw new Error('PNG 中未找到角色数据');
        var raw = parseCharaPayload(txt);
        if (!raw) throw new Error('角色卡数据格式错误');
        return [raw];
      }
      var t = await file.text(), j = null;
      try { j = JSON.parse(t); } catch (e) { throw new Error('JSON 解析失败'); }
      return Array.isArray(j) ? j : (j && Array.isArray(j.entries) ? j.entries : (j && Array.isArray(j.data) ? j.data : [j]));
    },
    /* v2.82 续修 · 用户选 A「全恢复」：
       只要上传的是 PNG / JSON 角色卡，就先走 SillyTavern 三步验证，
       含带世界书 / 规则的 PNG（不豁免）；charx / docx / md / txt / pdf 不用。
       解锁状态只存本机，一次验证终身有效。 */
    needsUnlock: function (file) {
      var nm = String((file && file.name) || '').toLowerCase();
      var ext = nm.split('.').pop();
      var ty = String((file && file.type) || '').toLowerCase();
      return ext === 'png' || ext === 'json' || ty === 'image/png' || ty === 'application/json';
    },
    onUnlocked: null,
    /* 测试 / 控制台可自检 */
    _internal: { verifyCardV2: verifyCardV2, tavernMarkers: tavernMarkers, findToken: findToken, insertTextChunk: insertTextChunk, readTextChunk: readTextChunk, inflateRawSync: inflateRawSync, zipEntries: zipEntries }
  };
})();
