/* النسخ التلقائي إلى درايف (المرحلة C2): رفع فقط.
   - يقرأ بياناتك ولا يكتب فيها، ولا يحذف شيئاً، ولا يرفع صوراً ولا مرفقات (D3 لاحقاً).
   - المجلد: masroofat/backups. ملف لكل شهر للعمليات (ops-YYYY-MM.json)، ملف لكل سنة للأرشيف (archive-YYYY.json)، وملف state.json لبقية البيانات.
   - يُحدَّث كل ملف في مكانه، ولا يُرفع إلا الملف الذي تغيّر محتواه (مقارنة بصمة SHA-256).
   - الصلاحية drive.file فقط: الملفات التي ينشئها التطبيق.
   - iOS لا يفتح نافذة جوجل إلا من لمسة، فالطلب التلقائي يجري عند أول لمسة بعد الفتح حين يكون الرفع مستحقاً. */
(function () {
  'use strict';
  var UI = window.UI, S = UI.screens, esc = UI.esc;
  UI.extra = UI.extra || {};

  var CLIENT_ID = '935000125311-ugjsscredaueh5nrfktqgk4d10i2n2dc.apps.googleusercontent.com';
  var SCOPE = 'https://www.googleapis.com/auth/drive.file';
  var ROOT = 'masroofat', SUB = 'backups';
  var K = { tok: 'dt_tok', st: 'ds_state2', log: 'ds_log' };
  var D = 'https://www.googleapis.com/drive/v3/files', U = 'https://www.googleapis.com/upload/drive/v3/files';
  var FIELDS = 'id,name,size,version,modifiedTime';
  var busy = false, tc = null, lastAsk = 0, P = null, timer = null, waitSign = false;

  /* ---------- تخزين خفيف على الجوال ---------- */
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function jget(k, d) { try { var x = JSON.parse(ls(k) || 'null'); return x == null ? d : x; } catch (e) { return d; } }
  function load() { var s = jget(K.st, {}); s.hashes = s.hashes || {}; s.ids = s.ids || {}; s.folder = s.folder || {}; s.freq = s.freq || 'daily'; if (s.auto === undefined) s.auto = true; return s; }
  var st = load();
  /* 0.2.56: كل الملفات تُختم بمعرّف الجهاز؛ تُعاد مرة واحدة لتُختم ما رُفع قبل ذلك */
  if (st.stampV !== 1) { st.stampV = 1; st.hashes = {}; st.lastDay = ''; ls(K.st, JSON.stringify(st)); }
  function devId() { var d = ls('ds_dev'); if (!d) { d = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2); ls('ds_dev', d); } return d; }
  function save() { ls(K.st, JSON.stringify(st)); }
  function clock(t) { return new Date(t).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  function log(m) { var l = jget(K.log, []); l.unshift(clock(Date.now()) + '  ' + m); ls(K.log, JSON.stringify(l.slice(0, 30))); }
  function repaint() { try { if (UI.cur && UI.cur.name === 'driveSync') UI.render(); } catch (e) {} }

  /* ---------- الموافقة (نفس رمز شاشة التجربة) ---------- */
  function tok() { return jget(K.tok, null); }
  function hasToken() { var t = tok(); return !!(t && t.t && t.exp > Date.now() + 60000); }
  function ready() { return !!(window.google && google.accounts && google.accounts.oauth2); }
  function loadGis() {
    return new Promise(function (res, rej) {
      if (ready()) return res();
      var old = document.querySelector('script[src*="gsi/client"]');
      var s = old || document.createElement('script');
      if (!old) { s.src = 'https://accounts.google.com/gsi/client'; s.async = true; document.head.appendChild(s); }
      s.addEventListener('load', function () { res(); }); s.addEventListener('error', function () { rej(new Error('تعذّر تحميل مكتبة جوجل: تأكد من الاتصال')); });
      if (ready()) res();
    });
  }
  function client() {
    if (tc) return tc;
    tc = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE,
      callback: function (r) {
        if (r && r.access_token) {
          ls(K.tok, JSON.stringify({ t: r.access_token, at: Date.now(), exp: Date.now() + Number(r.expires_in || 3600) * 1000 }));
          log('حُصل على موافقة'); var go = waitSign; waitSign = false; if (go) sync(); else repaint();
        } else { waitSign = false; st.err = 'فشل الحصول على موافقة: ' + ((r && (r.error_description || r.error)) || 'غير معروف'); save(); log(st.err); repaint(); }
      },
      error_callback: function (e) { waitSign = false; st.err = 'تعذّر فتح نافذة جوجل أو أُغلقت: ' + (e && e.type ? e.type : 'غير معروف'); save(); log(st.err); repaint(); }
    });
    return tc;
  }
  /* يجب أن يُستدعى داخل لمسة من المستخدم، وبعد تحميل المكتبة */
  function ask(thenSync) { client(); waitSign = !!thenSync; lastAsk = Date.now(); tc.requestAccessToken({ prompt: '' }); }

  /* ---------- بناء الملفات ---------- */
  function sha(str) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
  }
  function build() {
    var s = UI.st, parts = {}, byM = {}, byY = {};
    (s.ops || []).forEach(function (o) { var m = String(o.date || '').slice(0, 7) || 'undated'; (byM[m] = byM[m] || []).push(o); });
    Object.keys(byM).sort().forEach(function (m) { parts['ops-' + m + '.json'] = { kind: 'ops', meta: { month: m }, data: byM[m] }; });
    (s.archive || []).forEach(function (o) { var y = String(o.year || String(o.date || '').slice(0, 4) || '0'); (byY[y] = byY[y] || []).push(o); });
    Object.keys(byY).sort().forEach(function (y) { parts['archive-' + y + '.json'] = { kind: 'archive', meta: { year: y }, data: byY[y] }; });
    /* ملف كان مرفوعاً ولم يعد له بيانات (نُقلت عمليته لشهر آخر): يُرفع فارغاً حتى لا يبقى مكرَّراً */
    Object.keys(st.hashes).forEach(function (n) {
      if (parts[n] || n === 'state.json') return;
      var k = n.indexOf('ops-') === 0 ? 'ops' : 'archive'; parts[n] = { kind: k, meta: {}, data: [] };
    });
    var names = Object.keys(parts).sort();
    parts['state.json'] = { kind: 'state', meta: { parts: names }, data: { settings: s.settings, accounts: s.accounts, items: s.items, files: s.files, people: s.people, jars: s.jars, closes: s.closes, transfers: s.transfers } };
    return parts;
  }
  function body(name, part, dataStr) {
    var head = JSON.stringify(Object.assign({ app: 'masroofat', schema: UI.store.schema, file: name, kind: part.kind, exportedAt: new Date().toISOString() }, part.meta));
    return head.slice(0, -1) + ',"data":' + dataStr + '}';
  }
  /* يحسب ما تغيّر منذ آخر رفع ناجح */
  function compute() {
    var parts = build(), names = Object.keys(parts), out = { parts: parts, strs: {}, hashes: {}, names: [], total: names.length };
    return Promise.all(names.map(function (n) {
      var ds = JSON.stringify(parts[n].data); out.strs[n] = ds;
      return sha(ds + '|' + JSON.stringify(parts[n].meta)).then(function (h) { out.hashes[n] = h; if (st.hashes[n] !== h) out.names.push(n); });
    })).then(function () { out.names.sort(); return out; });
  }
  function refresh() {
    if (!UI.st || !UI.store || busy) return Promise.resolve(P);
    return compute().then(function (x) { P = x; return x; }).catch(function (e) { log('تعذّر حساب التغييرات: ' + e.message); return P; });
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(function () { refresh().then(function () { tryAuto(false); }); }, 2500); }

  /* ---------- نداءات درايف ---------- */
  function api(url, opt) {
    if (!hasToken()) return Promise.reject(new Error('NOTOKEN'));
    opt = opt || {}; opt.headers = Object.assign({ Authorization: 'Bearer ' + tok().t }, opt.headers || {});
    return fetch(url, opt).then(function (r) {
      if (r.status === 401) { ls(K.tok, null); throw new Error('NOTOKEN'); }
      if (r.status === 404) { var e = new Error('404'); e.code = 404; throw e; }
      if (!r.ok) return r.text().then(function (x) { var e = new Error('خطأ ' + r.status + ': ' + x.slice(0, 140)); e.status = r.status; throw e; });
      return r.json();
    });
  }
  function folder(name, parent) {
    var q = "name='" + name + "' and mimeType='application/vnd.google-apps.folder' and trashed=false" + (parent ? " and '" + parent + "' in parents" : '');
    return api(D + '?q=' + encodeURIComponent(q) + '&fields=files(id,name)').then(function (r) {
      if (r.files && r.files.length) return r.files[0].id;
      var meta = { name: name, mimeType: 'application/vnd.google-apps.folder' }; if (parent) meta.parents = [parent];
      return api(D + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) }).then(function (f) { log('أُنشئ المجلد «' + name + '»'); return f.id; });
    });
  }
  function ensureFolders() {
    if (st.folder.sub) return Promise.resolve(st.folder.sub);
    return folder(ROOT, null).then(function (r) { return folder(SUB, r).then(function (s) { st.folder = { root: r, sub: s }; save(); return s; }); });
  }
  function bytes(s) { return new TextEncoder().encode(s).length; }
  function multi(meta, content) {
    var b = 'ds' + Date.now();
    return { b: b, body: '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + content + '\r\n--' + b + '--' };
  }
  function patch(id, content) {
    var m = multi({ appProperties: { dev: devId() } }, content);
    return api(U + '/' + id + '?uploadType=multipart&fields=' + FIELDS, { method: 'PATCH', headers: { 'Content-Type': 'multipart/related; boundary=' + m.b }, body: m.body });
  }
  function create(name, content) {
    var m = multi({ name: name, parents: [st.folder.sub], mimeType: 'application/json', appProperties: { dev: devId() } }, content);
    return api(U + '?uploadType=multipart&fields=' + FIELDS, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + m.b }, body: m.body });
  }
  function upOne(name, x) {
    var content = body(name, x.parts[name], x.strs[name]), want = bytes(content);
    var viaSearch = function () {
      var q = "name='" + name + "' and '" + st.folder.sub + "' in parents and trashed=false";
      return api(D + '?q=' + encodeURIComponent(q) + '&fields=files(id,name)').then(function (r) { return r.files && r.files.length ? patch(r.files[0].id, content) : create(name, content); });
    };
    var p = st.ids[name] ? patch(st.ids[name], content).catch(function (e) { if (e.code === 404) { delete st.ids[name]; return viaSearch(); } throw e; }) : viaSearch();
    return p.then(function (f) {
      if (Number(f.size) !== want) throw new Error('حجم الملف المرفوع (' + f.size + ') لا يطابق المرسل (' + want + ') في «' + name + '»');
      st.ids[name] = f.id; st.hashes[name] = x.hashes[name]; save();
    });
  }

  /* يتأكد أن الملفات التي نظن أنها مرفوعة ما زالت في درايف (قد تُحذف يدوياً) فيعيد رفع المفقود */
  function verify() {
    var q = "'" + st.folder.sub + "' in parents and trashed=false";
    return api(D + '?q=' + encodeURIComponent(q) + '&pageSize=1000&fields=files(id,name,appProperties)').then(function (r) {
      var have = {}; (r.files || []).forEach(function (f) { have[f.id] = 1; });
      var other = (r.files || []).filter(function (f) { return f.name === 'state.json' && f.appProperties && f.appProperties.dev && f.appProperties.dev !== devId(); });
      if (other.length) { if (!st.takeover) { var g = new Error('GUARD'); g.guard = true; throw g; } delete st.hashes['state.json']; /* يُعاد ختمه بمعرّف هذا الجهاز */ }
      var lost = Object.keys(st.ids).filter(function (n) { return !have[st.ids[n]]; });
      lost.forEach(function (n) { delete st.ids[n]; delete st.hashes[n]; });
      if (lost.length) { save(); log('فُقد من درايف ' + lost.length + ' ملف، سيُعاد رفعه'); }
    }).catch(function (e) {
      if (e.guard) throw e;
      if (e.code === 404) { st.folder = {}; st.ids = {}; st.hashes = {}; save(); log('مجلد النسخ غير موجود في درايف، سيُنشأ من جديد'); return ensureFolders(); }
      throw e;
    });
  }

  /* إعادة المحاولة لانقطاع الاتصال العابر أو خطأ الخادم (حتى 3 محاولات) */
  function retry(fn, name) {
    var n = 0;
    function go() {
      return fn().catch(function (e) {
        var m = (e && e.message) || '', transient = e instanceof TypeError || /^خطأ (5\d\d|429)/.test(m);
        if (!transient || ++n >= 3) throw e;
        log('تعثّر «' + name + '» (' + (e instanceof TypeError ? 'اتصال' : m.slice(0, 12)) + ')، محاولة ' + (n + 1) + ' بعد ثوانٍ');
        return new Promise(function (r) { setTimeout(r, 3000 * n); }).then(go);
      });
    }
    return go();
  }

  /* ---------- الرفع ---------- */
  function sync() {
    if (busy) return Promise.resolve();
    busy = true; st.err = ''; save(); repaint();
    var n = 0, total = 0;
    return retry(ensureFolders, 'folders').then(function () { return retry(verify, 'verify'); }).then(compute).then(function (x) {
      P = x; total = x.total;
      return x.names.reduce(function (pr, name) { return pr.then(function () { var t0 = Date.now(); return retry(function () { return upOne(name, x); }, name).then(function () { n++; log(name + ': ' + Math.round(bytes(x.strs[name]) / 1024) + ' ك.ب في ' + ((Date.now() - t0) / 1000).toFixed(1) + ' ث'); }); }); }, Promise.resolve());
    }).then(function () {
      st.lastOk = Date.now(); st.lastDay = UI.today(); st.lastRun = { up: n, total: total }; st.err = ''; st.guard = false; st.takeover = false; save();
      log(n ? 'رُفع ' + n + ' من ' + total + ' ملف' : 'لا تغيير: كل شيء مرفوع (' + total + ' ملف)');
    }).catch(function (e) {
      if (e && e.guard) { st.guard = true; st.err = 'النسخة الموجودة في درايف رُفعت من جهاز آخر، فلم يرفع هذا الجهاز فوقها حتى لا تضيع بياناتها'; }
      else if (e && e.message === 'NOTOKEN') st.err = 'الموافقة منتهية: اضغط «ارفع الآن»';
      else if (/accessNotConfigured|has not been used|disabled/i.test(e && e.message || '')) st.err = 'واجهة Google Drive API غير مفعّلة في مشروع جوجل';
      else if (e instanceof TypeError) st.err = 'تعذّر الاتصال بالإنترنت أو بجوجل';
      else st.err = (e && e.message) || 'خطأ غير معروف';
      if (n) st.err += ' (رُفع ' + n + ' ملفاً قبل التوقف، ويُكمل الباقي في المرة القادمة)';
      save(); log('توقف الرفع: ' + st.err);
    }).then(function () { busy = false; return refresh(); }).then(function () { repaint(); });
  }

  /* ---------- متى يُطلب الرفع ---------- */
  function dueNow() {
    if (st.freq === 'manual') return false; if (!st.lastOk || !st.lastDay) return true;
    var days = Math.round((Date.parse(UI.today() + 'T00:00:00Z') - Date.parse(st.lastDay + 'T00:00:00Z')) / 86400000);
    return st.freq === 'weekly' ? days >= 7 : days >= 1;
  }
  function tryAuto(gesture) {
    if (!UI.st || busy || st.guard || !st.auto || !P || !P.names.length || !dueNow()) return;
    if (hasToken()) return void sync();
    if (!gesture) { if (!ready()) loadGis().catch(function () {}); return; }
    if (!ready() || Date.now() - lastAsk < 600000) return;
    ask(true);
  }
  document.addEventListener('click', function () { tryAuto(true); }, true);

  /* أي حفظ في المخزن يعيد حساب ما ينتظر الرفع (بعد هدوء ثانيتين ونصف) */
  try {
    var SP = Storage.Store.prototype;
    ['saveColl', 'saveSettings', 'saveAll', 'deleteIds', 'clearAll'].forEach(function (m) { var o = SP[m]; if (o) SP[m] = function () { schedule(); return o.apply(this, arguments); }; });
  } catch (e) {}
  var wait = setInterval(function () { if (UI.st) { clearInterval(wait); refresh().then(function () { tryAuto(false); }); } }, 400);
  setTimeout(function () { clearInterval(wait); }, 60000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && busy) log('خرجت من التطبيق أثناء الرفع: قد يتوقف الاتصال'); if (document.visibilityState === 'visible' && UI.st) refresh().then(function () { tryAuto(false); }); });

  /* ---------- تذكير في الرئيسية ---------- */
  var baseRem = UI.reminders;
  UI.reminders = function () {
    var out = baseRem ? baseRem() : [];
    try {
      var dis = UI.st.settings.dismissed || {}, key = 'ds-' + UI.today(), text = '';
      if (UI.st.ops.length && st.freq !== 'manual' && !dis[key]) {
        if (!st.lastOk) text = 'لم تُرفع نسخة إلى درايف بعد';
        else if (P && P.names.length) {
          var d = Math.round((Date.parse(UI.today() + 'T00:00:00Z') - Date.parse(st.lastDay + 'T00:00:00Z')) / 86400000);
          if (d >= (st.freq === 'weekly' ? 9 : 2)) text = 'لم يُرفع إلى درايف منذ ' + d + ' أيام';
        }
        if (text) out.push({ key: key, text: text, go: 'driveSync' });
      }
    } catch (e) {}
    return out;
  };

  /* ---------- الشاشة ---------- */
  function statusLine() {
    if (busy) return { c: '#b26a00', t: 'جارٍ الرفع… ابقَ في التطبيق حتى ينتهي' };
    if (st.err) return { c: '#c0392b', t: st.err };
    if (!st.lastOk) return { c: '#c0392b', t: 'لم يُرفع شيء بعد' };
    if (P && P.names.length) return { c: '#b26a00', t: 'بانتظار الرفع: ' + P.names.length + ' ملف تغيّر' };
    return { c: '#1f8f5a', t: 'كل شيء مرفوع' };
  }
  S.driveSync = function () {
    if (!ready()) loadGis().then(function () { client(); }).catch(function () {});
    var s = statusLine(), t = tok(), now = Date.now(), ts;
    if (hasToken()) ts = 'الموافقة سارية، تبقّى ' + Math.round((t.exp - now) / 60000) + ' دقيقة';
    else ts = 'الموافقة منتهية: تُطلب تلقائياً عند أول لمسة حين يستحق الرفع، أو بزر «ارفع الآن»';
    var h = '<div class="card"><b style="color:' + s.c + '">' + esc(s.t) + '</b>';
    h += '<div style="font-size:13px;color:#5b6475;margin-top:6px">' + (st.lastOk ? 'آخر رفع ناجح: ' + esc(clock(st.lastOk)) + (st.lastRun ? ' (رُفع ' + st.lastRun.up + ' من ' + st.lastRun.total + ' ملف)' : '') : 'لم يتم رفع بعد') + '</div>';
    h += '<div style="font-size:13px;color:#5b6475;margin-top:4px">' + esc(ts) + '</div></div>';
    if (st.guard) h += '<div class="card" style="border:1px solid #c0392b"><div style="font-size:13px;line-height:1.7">إن كان هذا هو جوالك الأساسي وتريد أن تحلّ نسخته محل نسخة الجهاز الآخر في درايف، اضغط الزر. وإن كان هذا جهازاً ثانوياً أو للتجربة فلا تضغط.</div><button class="cta" data-act="dsTakeover" style="margin-top:8px">نعم، اجعل هذا الجهاز مصدر النسخ</button></div>';
    h += '<div class="sect">التكرار</div>';
    [['daily', 'يومي (موصى به)'], ['weekly', 'كل 7 أيام'], ['manual', 'يدوي فقط']].forEach(function (f) { h += '<button class="cta ' + (st.freq === f[0] ? '' : 'sec') + '" data-act="dsFreq" data-v="' + f[0] + '">' + (st.freq === f[0] ? '✓ ' : '') + f[1] + '</button>'; });
    h += '<div class="sect">الرفع عند أول لمسة</div>';
    h += '<button class="cta ' + (st.auto ? '' : 'sec') + '" data-act="dsAuto">' + (st.auto ? '✓ مفعّل: يُطلب عند أول لمسة بعد الفتح' : 'متوقف: استخدم زر «ارفع الآن»') + '</button>';
    h += '<div style="font-size:13px;color:#5b6475;margin:12px 0;line-height:1.7">يرفع إلى مجلد ' + ROOT + '/' + SUB + ' في درايف: ملف لكل شهر للعمليات، وملف لكل سنة للأرشيف، وملف state.json للحسابات والبنود والإعدادات. يُحدَّث كل ملف في مكانه ولا يُرفع إلا ما تغيّر. هذا رفع فقط: لا يغيّر بياناتك ولا يحذف شيئاً، ولا يرفع الصور بعد. ابقَ في التطبيق أثناء الرفع، فخروجك منه يوقف الاتصال.</div>';
    var l = jget(K.log, []);
    h += '<div class="sect">السجل</div>' + (l.length ? l.slice(0, 20).map(function (x) { return '<div class="item" style="font-size:13px;direction:rtl"><span>' + esc(x) + '</span></div>'; }).join('') : '<div class="empty">لا شيء بعد</div>');
    return UI.page('النسخ إلى درايف', h, '<button class="cta" data-act="dsNow">' + (busy ? 'جارٍ الرفع…' : 'ارفع الآن') + '</button>');
  };
  UI.extra.dsNow = function () {
    if (busy || Date.now() - lastAsk < 3000) return;
    if (hasToken()) return void sync();
    if (!ready()) { loadGis().then(function () { client(); log('المكتبة جاهزة، اضغط «ارفع الآن» مرة ثانية'); repaint(); }).catch(function (e) { st.err = e.message; save(); repaint(); }); return; }
    st.err = ''; save(); ask(true);
  };
  UI.extra.dsTakeover = function () { st.takeover = true; st.guard = false; st.err = ''; save(); UI.extra.dsNow(); };
  UI.extra.dsFreq = function (t) { st.freq = t.dataset.v; save(); UI.render(); };
  UI.extra.dsAuto = function () { st.auto = !st.auto; save(); UI.render(); };

  /* صف في الإعدادات تحت «الحالة» */
  var base = S.settings;
  S.settings = function () {
    var h = base.apply(this, arguments), mark = '<div class="sect">المال</div>';
    var s = statusLine(), col = s.c === '#1f8f5a' ? '#1f8f5a' : s.c === '#c0392b' ? '#c0392b' : '#e0a020';
    var row = '<button class="item" data-go="driveSync"><span><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:' + col + ';margin-left:8px"></span>النسخ إلى درايف<div class="s">' + esc(s.t) + '</div></span>' + UI.ic('chev', 18) + '</button>';
    return typeof h === 'string' && h.indexOf(mark) > -1 ? h.replace(mark, row + mark) : h;
  };

  window.__ds = { build: build, compute: compute, sync: sync, state: function () { return st; }, refresh: refresh };
})();
