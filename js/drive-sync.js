/* النسخ التلقائي إلى درايف (المرحلة C2): رفع فقط.
   - يقرأ بياناتك ولا يكتب فيها إلا علامة الرفع على المرفق (fid وupAt). المرفقات (D3) تُرفع إلى masroofat/attachments/YYYY-MM ملفاً لكل مرفق، ويُحذف الأصل المحلي بعد 30 يوماً من تحقق الرفع والحجم.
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
  var busy = false, tc = null, lastAsk = 0, P = null, timer = null, after = null;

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
  function repaint() { try { if (UI.cur && (UI.cur.name === 'driveSync' || UI.cur.name === 'main')) UI.render(); } catch (e) {} }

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
          log('حُصل على موافقة'); var go = after; after = null; if (go) go(); else repaint();
        } else { after = null; st.err = 'فشل الحصول على موافقة: ' + ((r && (r.error_description || r.error)) || 'غير معروف'); save(); log(st.err); repaint(); }
      },
      error_callback: function (e) { after = null; st.err = 'تعذّر فتح نافذة جوجل أو أُغلقت: ' + (e && e.type ? e.type : 'غير معروف'); save(); log(st.err); repaint(); }
    });
    return tc;
  }
  /* يجب أن يُستدعى داخل لمسة من المستخدم، وبعد تحميل المكتبة */
  function ask(fn) { client(); after = fn || null; lastAsk = Date.now(); tc.requestAccessToken({ prompt: '' }); }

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
    parts['state.json'] = { kind: 'state', meta: { parts: names, counts: { ops: (s.ops || []).length, archive: (s.archive || []).length } }, data: { settings: s.settings, accounts: s.accounts, items: s.items, files: s.files, people: s.people, jars: s.jars, closes: s.closes, transfers: s.transfers } };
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
    })).then(function () { out.names.sort(); return pendingAtt(); }).then(function (l) { out.att = l; return out; });
  }
  function refresh() {
    if (!UI.st || !UI.store || busy) return Promise.resolve(P);
    return compute().then(function (x) { P = x; return x; }).catch(function (e) { log('تعذّر حساب التغييرات: ' + e.message); return P; });
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(function () { refresh().then(function () { tryAuto(false); }); }, 2500); }

  /* ---------- نداءات درايف ---------- */
  function api(url, opt) {
    if (!hasToken()) return Promise.reject(new Error('NOTOKEN'));
    opt = opt || {}; var raw = !!opt.raw; delete opt.raw; opt.headers = Object.assign({ Authorization: 'Bearer ' + tok().t }, opt.headers || {});
    return fetch(url, opt).then(function (r) {
      if (r.status === 401) { ls(K.tok, null); throw new Error('NOTOKEN'); }
      if (r.status === 404) { var e = new Error('404'); e.code = 404; throw e; }
      if (!r.ok) return r.text().then(function (x) { var e = new Error('خطأ ' + r.status + ': ' + x.slice(0, 140)); e.status = r.status; throw e; });
      return raw ? r.text() : r.json();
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
    return retry(ensureFolders, 'folders').then(function () { return retry(verify, 'verify'); }).then(syncAtt).then(compute).then(function (x) {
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


  /* ================= D3: المرفقات ================= */
  var AT = 'attachments', DROP_DAYS = 30;
  function allAtt() {
    var l = [];
    ((UI.st && UI.st.ops) || []).forEach(function (o) {
      var m = String(o.date || '').slice(0, 7) || 'undated';
      (o.att || []).forEach(function (a) { l.push({ a: a, o: o, m: m }); });
      (o.details || []).forEach(function (d) { (d.att || []).forEach(function (a) { l.push({ a: a, o: o, m: m }); }); });
    });
    return l;
  }
  /* ما له ملف محلي ولم يُرفع بعد */
  function pendingAtt() {
    if (!UI.store || !UI.store.blobKeys) return Promise.resolve([]);
    return UI.store.blobKeys().then(function (keys) { var k = {}; (keys || []).forEach(function (x) { k[x] = 1; }); return allAtt().filter(function (x) { return !x.a.fid && k[x.a.id]; }); }).catch(function () { return []; });
  }
  function attCounts() {
    var l = allAtt(); return { total: l.length, up: l.filter(function (x) { return x.a.fid; }).length, dropped: l.filter(function (x) { return x.a.dropped; }).length, pending: P && P.att ? P.att.length : 0 };
  }
  function attFolder(month) {
    st.folder.att = st.folder.att || {};
    if (st.folder.att[month]) return Promise.resolve(st.folder.att[month]);
    var r = st.folder.attRoot ? Promise.resolve(st.folder.attRoot) : folder(AT, st.folder.root).then(function (id) { st.folder.attRoot = id; save(); return id; });
    return r.then(function (root) { return folder(month, root); }).then(function (id) { st.folder.att[month] = id; save(); return id; });
  }
  function sendBin(existingId, name, parent, rec) {
    var b = 'da' + Date.now(), meta = existingId ? { appProperties: { dev: devId() } } : { name: name, parents: [parent], mimeType: rec.type, appProperties: { dev: devId() } };
    var body = new Blob(['--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + rec.type + '\r\n\r\n', new Blob([rec.buf], { type: rec.type }), '\r\n--' + b + '--']);
    return api((existingId ? U + '/' + existingId : U) + '?uploadType=multipart&fields=' + FIELDS, { method: existingId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: body });
  }
  function upAttOne(x) {
    return UI.store.getBlob(x.a.id).then(function (rec) {
      if (!rec || !rec.buf) return 'skip';
      var name = x.a.id + '.' + (rec.type === 'application/pdf' ? 'pdf' : 'jpg'), want = rec.buf.byteLength;
      var run = function () {
        return attFolder(x.m).then(function (fid) {
          var q = "name='" + name + "' and '" + fid + "' in parents and trashed=false";
          return api(D + '?q=' + encodeURIComponent(q) + '&fields=files(id,size)').then(function (r) {
            var ex = r.files && r.files[0];
            return ex && Number(ex.size) === want ? ex : sendBin(ex ? ex.id : null, name, fid, rec);
          });
        });
      };
      return run().catch(function (e) { if (e.code === 404) { st.folder.att = {}; delete st.folder.attRoot; save(); return run(); } throw e; }).then(function (f) {
        if (Number(f.size) !== want) throw new Error('حجم المرفق المرفوع (' + f.size + ') لا يطابق المحلي (' + want + ')');
        x.a.fid = f.id; x.a.upAt = new Date().toISOString(); x.a.dsize = want; return 'ok';
      });
    });
  }
  function seq(list, fn) { return list.reduce(function (pr, x) { return pr.then(function () { return fn(x); }); }, Promise.resolve()); }
  /* يرفع كل ما ينتظر، ثم يحذف الأصل المحلي لما مضى على رفعه 30 يوماً وتأكد حجمه في درايف */
  function syncAtt() {
    var changed = {}, up = 0, fail = 0, freed = 0;
    return pendingAtt().then(function (list) {
      return seq(list, function (x) {
        return retry(function () { return upAttOne(x); }, 'مرفق').then(function (r) { if (r === 'ok') { up++; changed[x.o.id] = x.o; } }).catch(function (e) {
          if (e && e.message === 'NOTOKEN') throw e;
          fail++; log('تعذّر رفع مرفق: ' + ((e && e.message) || 'خطأ').slice(0, 90));
        });
      });
    }).then(function () {
      var cut = Date.now() - DROP_DAYS * 86400000;
      var c = allAtt().filter(function (x) { return x.a.fid && x.a.upAt && Date.parse(x.a.upAt) < cut && !x.a.dropped; });
      return seq(c, function (x) {
        return api(D + '/' + x.a.fid + '?fields=id,size,trashed').then(function (f) {
          if (f.trashed || Number(f.size) !== x.a.dsize) { log('مرفق في درايف لا يطابق، أُبقي الأصل المحلي'); return; }
          return UI.store.getBlob(x.a.id).then(function (rec) {
            var fin = function () { x.a.dropped = 1; changed[x.o.id] = x.o; freed++; };
            if (!rec || !rec.buf) return fin();
            rec.buf = null; rec.dropped = 1; return UI.store.putBlob(rec).then(fin);
          });
        }).catch(function (e) { if (e && e.message === 'NOTOKEN') throw e; if (e && e.code === 404) { log('مرفق غير موجود في درايف، أُبقي الأصل المحلي'); return; } log('تعذّر التحقق من مرفق: ' + ((e && e.message) || '').slice(0, 80)); });
      });
    }).then(function () {
      var ops = Object.keys(changed).map(function (k) { return changed[k]; });
      return (ops.length ? UI.save({ ops: ops }) : Promise.resolve()).then(function () {
        if (up || freed || fail) log('المرفقات: رُفع ' + up + (freed ? '، فُرّغ من الجوال ' + freed : '') + (fail ? '، تعذّر ' + fail : ''));
        st.attFail = fail; save();
      });
    });
  }
  /* واجهة لعارض المرفقات: جلب الأصل من درايف عند الضغط */
  UI.drive = {
    status: function () { return statusLine(); },
    lastOk: function () { return st.lastOk || 0; },
    has: hasToken,
    ask: function (cb) {
      if (hasToken()) return cb();
      if (!ready()) { loadGis().then(function () { client(); UI.toast('المكتبة جاهزة، اضغط مرة ثانية'); }).catch(function (e) { UI.toast(e.message); }); return; }
      ask(cb);
    },
    /* قراءة نص صورة: ملف مؤقت في درايف يُحذف فوراً */
    ocr: function (buf, type) {
      var b = 'ocr' + Date.now();
      var body = new Blob(['--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify({ name: 'ocr-temp', mimeType: 'application/vnd.google-apps.document' }) + '\r\n--' + b + '\r\nContent-Type: ' + (type || 'image/jpeg') + '\r\n\r\n', buf, '\r\n--' + b + '--']);
      return api(U + '?uploadType=multipart&ocrLanguage=ar&fields=id', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: body }).then(function (f) {
        var del = function () { return fetch(D + '/' + f.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + tok().t } }).catch(function () {}); };
        return api(D + '/' + f.id + '/export?mimeType=text/plain', { raw: true }).then(function (t) { return del().then(function () { return t; }); }, function (e) { return del().then(function () { throw e; }); });
      });
    },
    fetchFile: function (fid) {
      return fetch(D + '/' + fid + '?alt=media', { headers: { Authorization: 'Bearer ' + tok().t } }).then(function (r) {
        if (r.status === 401) { ls(K.tok, null); throw new Error('انتهت الموافقة، اضغط مرة ثانية'); }
        if (r.status === 404) throw new Error('الملف محذوف من درايف');
        if (!r.ok) throw new Error('خطأ ' + r.status);
        return r.arrayBuffer();
      });
    },
    trash: function (fid) {
      if (!fid || !hasToken()) return Promise.resolve(false);
      return api(D + '/' + fid + '?fields=id', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }).then(function () { return true; }, function () { return false; });
    },
    counts: attCounts
  };

  /* ---------- متى يُطلب الرفع ---------- */
  function dueNow() {
    if (st.freq === 'manual') return false; if (!st.lastOk || !st.lastDay) return true;
    var days = Math.round((Date.parse(UI.today() + 'T00:00:00Z') - Date.parse(st.lastDay + 'T00:00:00Z')) / 86400000);
    return st.freq === 'weekly' ? days >= 7 : days >= 1;
  }
  function tryAuto(gesture) {
    if (!UI.st || busy || st.guard || !st.auto || !P || !(P.names.length || (P.att || []).length) || !dueNow()) return;
    if (hasToken()) return void sync();
    if (!gesture) { if (!ready()) loadGis().catch(function () {}); return; }
    if (!ready() || Date.now() - lastAsk < 600000) return;
    ask(sync);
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
        else if (P && (P.names.length || (P.att || []).length)) {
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
    if (P && (P.names.length || (P.att || []).length)) return { c: '#b26a00', t: 'بانتظار الرفع: ' + (P.names.length ? P.names.length + ' ملف تغيّر' : '') + (P.names.length && (P.att || []).length ? ' و' : '') + ((P.att || []).length ? (P.att || []).length + ' مرفق' : '') + (st.auto && !st.guard && st.freq !== 'manual' && !dueNow() ? (st.freq === 'weekly' ? ' · مؤجل تلقائياً حتى يمضي 7 أيام' : ' · مؤجل تلقائياً إلى الغد') + '، أو اضغط «ارفع الآن»' : '') };
    return { c: '#1f8f5a', t: 'كل شيء مرفوع' };
  }
  S.driveSync = function () {
    if (!ready()) loadGis().then(function () { client(); }).catch(function () {});
    var s = statusLine(), t = tok(), now = Date.now(), ts;
    if (hasToken()) ts = 'الموافقة سارية، تبقّى ' + Math.round((t.exp - now) / 60000) + ' دقيقة';
    else ts = 'الموافقة منتهية: تُطلب تلقائياً عند أول لمسة حين يستحق الرفع، أو بزر «ارفع الآن»';
    var h = '<div class="card"><b style="color:' + s.c + '">' + esc(s.t) + '</b>';
    h += '<div style="font-size:13px;color:#5b6475;margin-top:6px">' + (st.lastOk ? 'آخر رفع ناجح: ' + esc(clock(st.lastOk)) + (st.lastRun ? ' (رُفع ' + st.lastRun.up + ' من ' + st.lastRun.total + ' ملف)' : '') : 'لم يتم رفع بعد') + '</div>';
    h += '<div style="font-size:13px;color:#5b6475;margin-top:4px">' + esc(ts) + '</div>';
    var ac = attCounts(); if (ac.total) h += '<div style="font-size:13px;color:#5b6475;margin-top:4px">المرفقات: ' + ac.total + ' · في درايف ' + ac.up + ' · بانتظار الرفع ' + ac.pending + (ac.dropped ? ' · الأصل محذوف من الجوال ' + ac.dropped : '') + (st.attFail ? ' · تعذّر ' + st.attFail : '') + '</div>';
    h += '</div>';
    if (st.guard) h += '<div class="card" style="border:1px solid #c0392b"><div style="font-size:13px;line-height:1.7">إن كان هذا هو جوالك الأساسي وتريد أن تحلّ نسخته محل نسخة الجهاز الآخر في درايف، اضغط الزر. وإن كان هذا جهازاً ثانوياً أو للتجربة فلا تضغط.</div><button class="cta" data-act="dsTakeover" style="margin-top:8px">نعم، اجعل هذا الجهاز مصدر النسخ</button></div>';
    h += '<div class="sect">التكرار</div>';
    [['daily', 'يومي (موصى به)'], ['weekly', 'كل 7 أيام'], ['manual', 'يدوي فقط']].forEach(function (f) { h += '<button class="cta ' + (st.freq === f[0] ? '' : 'sec') + '" data-act="dsFreq" data-v="' + f[0] + '">' + (st.freq === f[0] ? '✓ ' : '') + f[1] + '</button>'; });
    h += '<div class="sect">الرفع عند أول لمسة</div>';
    h += '<button class="cta ' + (st.auto ? '' : 'sec') + '" data-act="dsAuto">' + (st.auto ? '✓ مفعّل: يُطلب عند أول لمسة بعد الفتح' : 'متوقف: استخدم زر «ارفع الآن»') + '</button>';
    h += '<div style="font-size:13px;color:#5b6475;margin:12px 0;line-height:1.7">يرفع إلى مجلد ' + ROOT + '/' + SUB + ' في درايف: ملف لكل شهر للعمليات، وملف لكل سنة للأرشيف، وملف state.json للحسابات والبنود والإعدادات. يُحدَّث كل ملف في مكانه ولا يُرفع إلا ما تغيّر. والمرفقات (الصور وPDF) تُرفع إلى مجلد attachments ملفاً لكل مرفق في مجلد لكل شهر، وبعد 30 يوماً من رفعه والتحقق من حجمه يُحذف الأصل من الجوال ويبقى المصغّر. ابقَ في التطبيق أثناء الرفع، فخروجك منه يوقف الاتصال.</div>';
    h += '<div class="sect">استعادة</div><button class="item" data-go="driveRestore"><span>استعادة من درايف<div class="s">فحص النسخة ثم استبدال بيانات هذا الجهاز بها بعد تأكيدك</div></span>' + UI.ic('chev', 18) + '</button>';
    var l = jget(K.log, []);
    h += '<div class="sect">السجل</div>' + (l.length ? l.slice(0, 20).map(function (x) { return '<div class="item" style="font-size:13px;direction:rtl"><span>' + esc(x) + '</span></div>'; }).join('') : '<div class="empty">لا شيء بعد</div>');
    return UI.page('النسخ إلى درايف', h, '<button class="cta" data-act="dsNow">' + (busy ? 'جارٍ الرفع…' : 'ارفع الآن') + '</button>');
  };
  UI.extra.dsNow = function () {
    if (busy || Date.now() - lastAsk < 3000) return;
    if (hasToken()) return void sync();
    if (!ready()) { loadGis().then(function () { client(); log('المكتبة جاهزة، اضغط «ارفع الآن» مرة ثانية'); repaint(); }).catch(function (e) { st.err = e.message; save(); repaint(); }); return; }
    st.err = ''; save(); ask(sync);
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


  /* ================= C3: استعادة من درايف ================= */
  /* الاستعادة تنزّل كل الملفات وتتحقق منها كاملة في الذاكرة أولاً، ولا تكتب في الجهاز قبل ذلك ولا قبل تأكيدك.
     قبل الاستبدال تُحفظ نسخة أمان من بيانات الجهاز (مفتاح preRestore) للتراجع. */
  var RB = null, rbBusy = false, rbMsg = '', rbProg = '';
  function repaintR() { try { if (UI.cur && UI.cur.name === 'driveRestore') UI.render(); } catch (e) {} }
  function findFolder(name, parent) {
    var q = "name='" + name + "' and mimeType='application/vnd.google-apps.folder' and trashed=false" + (parent ? " and '" + parent + "' in parents" : '');
    return api(D + '?q=' + encodeURIComponent(q) + '&fields=files(id,name)').then(function (r) { return r.files && r.files.length ? r.files[0].id : null; });
  }
  function dl(file, label) {
    return retry(function () { return api(D + '/' + file.id + '?alt=media', { raw: true }); }, label).then(function (t) {
      if (file.size && Number(file.size) !== bytes(t)) throw new Error('تنزيل «' + label + '» ناقص: الحجم ' + bytes(t) + ' بدل ' + file.size);
      var j; try { j = JSON.parse(t); } catch (e) { throw new Error('الملف «' + label + '» تالف: ليس بيانات صالحة'); }
      if (!j || j.app !== 'masroofat') throw new Error('الملف «' + label + '» ليس من هذا التطبيق');
      return j;
    });
  }
  function scan() {
    if (rbBusy) return; rbBusy = true; RB = null; rbMsg = ''; rbProg = 'يبحث عن النسخة في درايف…'; repaintR();
    var files = {}, stateFile = null, sj = null, names = [], loaded = {};
    retry(function () { return findFolder(ROOT, null); }, 'root').then(function (r) {
      if (!r) throw new Error('لا يوجد مجلد ' + ROOT + ' في درايف لهذا الحساب: لم يُرفع شيء بعد، أو الحساب غير حساب الرفع');
      return retry(function () { return findFolder(SUB, r); }, 'sub');
    }).then(function (sub) {
      if (!sub) throw new Error('لا يوجد مجلد ' + SUB + ' داخل ' + ROOT);
      return retry(function () { return api(D + '?q=' + encodeURIComponent("'" + sub + "' in parents and trashed=false") + '&pageSize=1000&fields=files(id,name,size,appProperties)'); }, 'list');
    }).then(function (r) {
      (r.files || []).forEach(function (f) { files[f.name] = f; });
      stateFile = files['state.json']; if (!stateFile) throw new Error('لا يوجد state.json في النسخة');
      rbProg = 'تنزيل state.json…'; repaintR();
      return dl(stateFile, 'state.json');
    }).then(function (j) {
      sj = j;
      if (sj.kind !== 'state' || !sj.data || !Array.isArray(sj.parts)) throw new Error('ملف state.json غير مكتمل (قد يكون من إصدار أقدم من الرفع)');
      if (sj.schema > Storage.SCHEMA) throw new Error('هذه النسخة أحدث من التطبيق؛ حدّث التطبيق أولاً');
      names = sj.parts.slice();
      var miss = names.filter(function (n) { return !files[n]; });
      if (miss.length) throw new Error('ملفات ناقصة في درايف: ' + miss.join('، '));
      return names.reduce(function (pr, n, i) {
        return pr.then(function () { rbProg = 'تنزيل ' + n + ' (' + (i + 1) + ' من ' + names.length + ')…'; repaintR(); return dl(files[n], n).then(function (x) { loaded[n] = x; }); });
      }, Promise.resolve());
    }).then(function () {
      var ops = [], arc = [];
      names.forEach(function (n) {
        var x = loaded[n]; if (!Array.isArray(x.data)) throw new Error('الملف «' + n + '» بلا بيانات صالحة');
        if (n.indexOf('ops-') === 0) ops = ops.concat(x.data); else if (n.indexOf('archive-') === 0) arc = arc.concat(x.data);
      });
      if (sj.counts && (sj.counts.ops !== ops.length || sj.counts.archive !== arc.length)) throw new Error('العدد لا يطابق: المتوقع ' + sj.counts.ops + ' عملية و' + sj.counts.archive + ' في الأرشيف، والمُنزَّل ' + ops.length + ' و' + arc.length);
      var d = sj.data, data = { settings: d.settings, accounts: d.accounts, items: d.items, files: d.files, people: d.people, jars: d.jars, closes: d.closes, transfers: d.transfers, ops: ops, archive: arc };
      if (!data.settings || !Array.isArray(data.accounts) || !Array.isArray(data.items)) throw new Error('ملف الحالة ينقصه الحسابات أو البنود');
      RB = { data: data, at: sj.exportedAt, mine: !!(stateFile.appProperties && stateFile.appProperties.dev === devId()), counts: { ops: ops.length, archive: arc.length, accounts: data.accounts.length, transfers: (data.transfers || []).length, files: names.length + 1 }, verifiedCounts: !!sj.counts };
    }).catch(function (e) {
      rbMsg = e && e.message === 'NOTOKEN' ? 'الموافقة منتهية: اضغط الزر مرة ثانية' : e instanceof TypeError ? 'تعذّر الاتصال بالإنترنت أو بجوجل' : ((e && e.message) || 'خطأ غير معروف');
      log('فحص النسخة فشل: ' + rbMsg);
    }).then(function () { rbBusy = false; rbProg = ''; repaintR(); });
  }
  function applyRestore() {
    if (!RB || rbBusy) return;
    var s = UI.st, lo = s.ops.length, la = (s.archive || []).length;
    if (!confirm('سيُستبدل كل ما في هذا الجهاز (' + lo + ' عملية و' + la + ' في الأرشيف) بنسخة درايف (' + RB.counts.ops + ' عملية و' + RB.counts.archive + ' في الأرشيف). تُحفظ قبلها نسخة أمان من بيانات هذا الجهاز للتراجع. متابعة؟')) return;
    if ((lo > 0 || la > 0) && !confirm('تأكيد أخير: بيانات هذا الجهاز ليست فارغة. هل تريد فعلاً استبدالها؟')) return;
    rbBusy = true; rbProg = 'يحفظ نسخة الأمان ثم يستبدل…'; repaintR();
    UI.store.a.put('meta', { key: 'preRestore', value: UI.store.exportJSON(), at: new Date().toISOString() }).then(function () {
      st.hasPre = true; save();
      return UI.store.importData(RB.data);
    }).then(function () {
      st.freq = 'manual'; st.auto = false; st.hashes = {}; st.ids = {}; st.folder = {}; st.lastOk = 0; st.lastDay = ''; st.err = ''; st.guard = false;
      st.restore = { at: Date.now(), fromAt: RB.at, counts: RB.counts, verified: RB.verifiedCounts }; save();
      location.reload();
    }).catch(function (e) { rbBusy = false; rbProg = ''; rbMsg = 'فشلت الاستعادة: ' + ((e && e.message) || 'خطأ'); repaintR(); });
  }
  function undoRestore() {
    UI.store.a.get('meta', 'preRestore').then(function (r) {
      if (!r || !r.value) throw new Error('لا توجد نسخة أمان');
      var j = JSON.parse(r.value);
      if (!confirm('سيعود هذا الجهاز إلى بياناته قبل الاستعادة (' + (j.data.ops || []).length + ' عملية). متابعة؟')) return;
      return UI.store.importData(j.data).then(function () { st.restore = null; save(); location.reload(); });
    }).catch(function (e) { rbMsg = 'تعذّر التراجع: ' + ((e && e.message) || 'خطأ'); repaintR(); });
  }
  function fmt2(c) { return Number(UI.E ? UI.E.riyal(c) : Engine.riyal(c)).toFixed(2); }
  function reportHtml() {
    var r = st.restore, s = UI.st, E = Engine, h = '', bal = E.balances(s), dn = E.dailyNumber(s, UI.today());
    var au = []; try { au = E.audit(s).filter(function (x) { return x.level === 'err'; }); } catch (e) {}
    var ok = s.ops.length === r.counts.ops && (s.archive || []).length === r.counts.archive;
    h += '<div class="card"><b style="color:' + (ok && !au.length ? '#1f8f5a' : '#c0392b') + '">' + (ok && !au.length ? 'اكتملت الاستعادة وتطابقت الأعداد' : 'تمت الاستعادة، لكن راجع الملاحظات') + '</b>';
    h += '<div style="font-size:13px;color:#5b6475;margin-top:6px;line-height:1.8">العمليات: ' + s.ops.length + ' (المتوقع ' + r.counts.ops + ')<br>الأرشيف: ' + (s.archive || []).length + ' (المتوقع ' + r.counts.archive + ')<br>الحسابات: ' + s.accounts.length + ' · التحويلات: ' + (s.transfers || []).length + '<br>فحص السلامة: ' + (au.length ? au.length + ' خطأ يحتاج مراجعة' : 'سليم') + '<br>الرقم اليومي الآن: ' + (dn.ok ? Number(dn.number).toFixed(2) : 'غير محدد') + '<br>النسخة المستعادة رُفعت: ' + esc(r.fromAt ? clock(r.fromAt) : '—') + (r.verified ? '' : '<br>(النسخة من إصدار أقدم: لا يوجد فيها عدّاد للمطابقة)') + '</div></div>';
    h += '<div class="sect">الأرصدة بعد الاستعادة (قارنها بجوالك الأساسي)</div>';
    h += s.accounts.filter(function (a) { return !a.archived; }).map(function (a) { return '<div class="item"><span>' + esc(a.name) + '</span><b>' + fmt2(bal[a.id] || 0) + '</b></div>'; }).join('');
    h += '<div style="font-size:13px;color:#5b6475;margin:10px 0">الرفع التلقائي موقوف على هذا الجهاز عمداً، حتى لا يكتب فوق نسخة جوالك الأساسي.</div>';
    h += '<button class="cta sec" data-act="dsHideReport">إخفاء التقرير</button>';
    return h;
  }
  S.driveRestore = function () {
    var h = '';
    if (st.restore) h += reportHtml();
    if (rbMsg) h += '<div class="err" style="margin:10px 0">' + esc(rbMsg) + '</div>';
    if (rbBusy) h += '<div class="card"><b style="color:#b26a00">' + esc(rbProg || 'جارٍ العمل…') + '</b><div style="font-size:13px;color:#5b6475;margin-top:4px">ابقَ في التطبيق حتى ينتهي.</div></div>';
    else if (RB) {
      var s = UI.st;
      h += '<div class="card"><b>النسخة التي في درايف سليمة</b><div style="font-size:13px;color:#5b6475;margin-top:6px;line-height:1.8">رُفعت: ' + esc(RB.at ? clock(RB.at) : '—') + '<br>' + (RB.mine ? 'من هذا الجهاز' : 'من جهاز آخر') + '<br>العمليات: ' + RB.counts.ops + ' · الأرشيف: ' + RB.counts.archive + '<br>الحسابات: ' + RB.counts.accounts + ' · التحويلات: ' + RB.counts.transfers + '<br>' + (RB.verifiedCounts ? 'الأعداد طابقت العدّاد المسجّل في النسخة.' : 'لا عدّاد للمطابقة في هذه النسخة (رفع أقدم).') + '</div></div>';
      h += '<div class="card"><b>هذا الجهاز الآن</b><div style="font-size:13px;color:#5b6475;margin-top:6px;line-height:1.8">العمليات: ' + s.ops.length + ' · الأرشيف: ' + (s.archive || []).length + '<br>الحسابات: ' + s.accounts.length + '</div></div>';
      h += '<div style="font-size:13px;color:#5b6475;margin:10px 0;line-height:1.7">الاستبدال يمسح بيانات هذا الجهاز ويضع بيانات النسخة. تُحفظ نسخة أمان قبله وتقدر تتراجع.</div>';
      h += '<button class="cta" data-act="dsApply">استبدال بيانات هذا الجهاز بالنسخة</button><button class="cta sec" data-act="dsScan">إعادة الفحص</button>';
    } else {
      h += '<div class="card" style="font-size:13px;line-height:1.8;color:#5b6475">يفحص النسخة التي رُفعت إلى درايف: ينزّل كل الملفات ويتحقق منها، ولا يكتب شيئاً في هذا الجهاز. بعد الفحص ترى المعاينة ثم تقرر. تسجيل الدخول بحساب جوجل الذي رُفعت منه النسخة.</div>';
      h += '<button class="cta" data-act="dsScan">افحص النسخة في درايف</button>';
    }
    if (st.hasPre) h += '<div class="sect">تراجع</div><button class="cta sec" data-act="dsUndo">تراجع: أعد بيانات هذا الجهاز قبل آخر استعادة</button>';
    return UI.page('استعادة من درايف', h);
  };
  UI.extra.dsScan = function () {
    if (rbBusy) return;
    if (hasToken()) return void scan();
    if (!ready()) { loadGis().then(function () { client(); rbMsg = 'المكتبة جاهزة، اضغط الزر مرة ثانية'; repaintR(); }).catch(function (e) { rbMsg = e.message; repaintR(); }); return; }
    rbMsg = ''; ask(scan);
  };
  UI.extra.dsApply = applyRestore;
  UI.extra.dsUndo = undoRestore;
  UI.extra.dsHideReport = function () { st.restore = null; save(); UI.render(); };

  /* مؤشر «جارٍ الرفع» في الرئيسية */
  var baseMain = S.main;
  S.main = function () {
    var h = baseMain.apply(this, arguments);
    if (busy && typeof h === 'string' && h.indexOf('<div class="num">') > -1) h = h.replace('<div class="num">', '<div style="text-align:center;font-size:13px;color:#fff;margin-top:6px">● جارٍ الرفع إلى درايف… ابقَ في التطبيق</div><div class="num">');
    return h;
  };

  window.__ds = { build: build, compute: compute, sync: sync, state: function () { return st; }, refresh: refresh };
})();
